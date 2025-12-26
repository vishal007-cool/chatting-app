import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged, 
  signOut,
  signInWithCustomToken
} from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  setDoc, 
  getDoc, 
  collection, 
  onSnapshot, 
  addDoc, 
  serverTimestamp, 
  arrayUnion,
  deleteDoc,
  updateDoc
} from 'firebase/firestore';
import { 
  MessageSquare, 
  LogOut, 
  UserPlus, 
  Send, 
  User, 
  Copy, 
  CheckCircle2,
  X,
  Mail,
  Lock,
  UserCircle,
  AlertCircle,
  Image as ImageIcon,
  Paperclip,
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Download,
  FileText,
  Video,
  VideoOff
} from 'lucide-react';

// --- Firebase Configuration ---
const firebaseConfig = {
  apiKey: "AIzaSyAAi4ZMaYrs0skxk17q2nJnPONSOXNxtBg",
  authDomain: "chating-app-8e76d.firebaseapp.com",
  projectId: "chating-app-8e76d",
  storageBucket: "chating-app-8e76d.firebasestorage.app",
  messagingSenderId: "191947733126",
  appId: "1:191947733126:web:eabb0ee1808831eec7f907",
  measurementId: "G-8FR7YW1FN9"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const appId = typeof __app_id !== 'undefined' ? __app_id : 'chating-app-8e76d';

const App = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeChat, setActiveChat] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [showAddContact, setShowAddContact] = useState(false);
  const [searchId, setSearchId] = useState("");
  const [copySuccess, setCopySuccess] = useState(false);
  const [error, setError] = useState(null);
  
  // Auth Form State
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Calling State
  const [callStatus, setCallStatus] = useState('idle'); // idle, calling, incoming, active
  const [callType, setCallType] = useState('audio'); // audio or video
  const [callData, setCallData] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  
  const pc = useRef(null);
  const localVideoRef = useRef();
  const remoteVideoRef = useRef();
  const scrollRef = useRef();
  const fileInputRef = useRef();

  // 1. Authentication Lifecycle
  useEffect(() => {
    const initAuth = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        try {
          await signInWithCustomToken(auth, __initial_auth_token);
        } catch (tokenErr) {
          console.log("Custom token mismatch ignored.");
        }
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
      if (u) syncUserProfile(u);
    });
    return () => unsubscribe();
  }, []);

  // 2. Sync User Profile
  const syncUserProfile = async (u, name) => {
    if (!u) return;
    try {
      const userRef = doc(db, 'artifacts', appId, 'public', 'data', 'users', u.uid);
      const userSnap = await getDoc(userRef);
      const currentData = userSnap.exists() ? userSnap.data() : {};
      await setDoc(userRef, {
        displayName: name || currentData.displayName || u.displayName || u.email?.split('@')[0] || "User",
        email: u.email,
        photoURL: currentData.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.uid}`,
        uid: u.uid,
        lastSeen: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      console.error("Profile sync failed:", err);
    }
  };

  // 3. Listen for Contacts
  useEffect(() => {
    if (!user) {
      setContacts([]);
      return;
    }
    const contactRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'contacts');
    const unsubscribe = onSnapshot(contactRef, async (docSnap) => {
      if (docSnap.exists()) {
        const contactIds = docSnap.data().uids || [];
        const contactDetails = [];
        for (const id of contactIds) {
          try {
            const uRef = doc(db, 'artifacts', appId, 'public', 'data', 'users', id);
            const uSnap = await getDoc(uRef);
            if (uSnap.exists()) contactDetails.push(uSnap.data());
          } catch (err) { console.error(err); }
        }
        setContacts(contactDetails);
      }
    }, (err) => {
      if (err.code === 'permission-denied') setContacts([]);
    });
    return () => unsubscribe();
  }, [user]);

  // 4. Listen for Messages
  useEffect(() => {
    if (!user || !activeChat) {
      setMessages([]);
      return;
    }
    const chatId = [user.uid, activeChat.uid].sort().join('_');
    const msgQuery = collection(db, 'artifacts', appId, 'public', 'data', 'chats', chatId, 'messages');
    const unsubscribe = onSnapshot(msgQuery, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })).sort((a, b) => (a.timestamp?.seconds || 0) - (b.timestamp?.seconds || 0));
      setMessages(msgs);
    }, (err) => {
      if (err.code === 'permission-denied') setMessages([]);
    });
    return () => unsubscribe();
  }, [user, activeChat]);

  // 5. Calling Listener
  useEffect(() => {
    if (!user) return;
    const callsCol = collection(db, 'artifacts', appId, 'public', 'data', 'calls');
    const unsubscribe = onSnapshot(callsCol, (snapshot) => {
      snapshot.docChanges().forEach(async (change) => {
        const data = change.doc.data();
        if (change.type === 'added' && data.receiverId === user.uid && data.status === 'pending') {
          setCallStatus('incoming');
          setCallType(data.type || 'audio');
          setCallData({ ...data, id: change.doc.id });
        }
        if (change.type === 'modified' && data.callerId === user.uid && data.status === 'accepted') {
          handleCallAccepted(data);
        }
        if (change.type === 'removed' || data.status === 'ended') {
          if (callData?.id === change.doc.id) endCallLocally();
        }
      });
    });
    return () => unsubscribe();
  }, [user, callData]);

  // Video Stream Assignment
  useEffect(() => {
    if (localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteStream && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // --- Handlers ---

  const handleAuth = async (e) => {
    e.preventDefault();
    setError(null);
    setAuthLoading(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await syncUserProfile(cred.user, displayName);
      }
    } catch (err) {
      setError(err.message.replace("Firebase: ", ""));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setActiveChat(null);
    signOut(auth);
  };

  const addContact = async () => {
    if (!searchId || !user) return;
    const cleanId = searchId.trim();
    if (cleanId === user.uid) {
      setError("You cannot add yourself.");
      return;
    }
    setError(null);
    try {
      const targetUserRef = doc(db, 'artifacts', appId, 'public', 'data', 'users', cleanId);
      const targetSnap = await getDoc(targetUserRef);
      if (!targetSnap.exists()) {
        setError("User ID not found.");
        return;
      }
      const myContactsRef = doc(db, 'artifacts', appId, 'users', user.uid, 'settings', 'contacts');
      await setDoc(myContactsRef, { uids: arrayUnion(cleanId) }, { merge: true });
      setShowAddContact(false);
      setSearchId("");
    } catch (err) { setError("Failed to add friend."); }
  };

  const sendMessage = async (e, fileData = null) => {
    if (e) e.preventDefault();
    if (!newMessage.trim() && !fileData) return;
    if (!activeChat || !user) return;

    const chatId = [user.uid, activeChat.uid].sort().join('_');
    const msgCollection = collection(db, 'artifacts', appId, 'public', 'data', 'chats', chatId, 'messages');

    try {
      await addDoc(msgCollection, {
        text: newMessage,
        senderId: user.uid,
        timestamp: serverTimestamp(),
        attachment: fileData
      });
      setNewMessage("");
    } catch (err) { console.error(err); }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setError("File size must be under 1MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const fileData = {
        name: file.name,
        type: file.type,
        data: event.target.result
      };
      sendMessage(null, fileData);
    };
    reader.readAsDataURL(file);
    e.target.value = null;
  };

  // --- Calling Logic ---

  const setupWebRTC = async (type) => {
    const configuration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
    pc.current = new RTCPeerConnection(configuration);
    
    const constraints = { 
      audio: true, 
      video: type === 'video' 
    };

    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    stream.getTracks().forEach(track => pc.current.addTrack(track, stream));
    setLocalStream(stream);
    
    pc.current.ontrack = (event) => {
      setRemoteStream(event.streams[0]);
    };
    
    return stream;
  };

  const startCall = async (type) => {
    if (!activeChat) return;
    setCallStatus('calling');
    setCallType(type);
    
    try {
      const stream = await setupWebRTC(type);
      const offer = await pc.current.createOffer();
      await pc.current.setLocalDescription(offer);

      const callDoc = await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'calls'), {
        callerId: user.uid,
        callerName: user.displayName || user.email.split('@')[0],
        receiverId: activeChat.uid,
        status: 'pending',
        type: type,
        offer: { sdp: offer.sdp, type: offer.type },
        timestamp: serverTimestamp()
      });
      setCallData({ id: callDoc.id, receiverId: activeChat.uid });
    } catch (err) {
      console.error(err);
      endCallLocally();
    }
  };

  const acceptCall = async () => {
    if (!callData) return;
    try {
      const stream = await setupWebRTC(callType);
      await pc.current.setRemoteDescription(new RTCSessionDescription(callData.offer));
      const answer = await pc.current.createAnswer();
      await pc.current.setLocalDescription(answer);

      const callRef = doc(db, 'artifacts', appId, 'public', 'data', 'calls', callData.id);
      await updateDoc(callRef, {
        status: 'accepted',
        answer: { sdp: answer.sdp, type: answer.type }
      });
      setCallStatus('active');
    } catch (err) {
      console.error(err);
      endCallLocally();
    }
  };

  const handleCallAccepted = async (data) => {
    if (data.answer && pc.current.signalingState !== 'stable') {
      await pc.current.setRemoteDescription(new RTCSessionDescription(data.answer));
      setCallStatus('active');
    }
  };

  const endCall = async () => {
    if (callData?.id) {
      const callRef = doc(db, 'artifacts', appId, 'public', 'data', 'calls', callData.id);
      await deleteDoc(callRef).catch(() => {});
    }
    endCallLocally();
  };

  const endCallLocally = () => {
    if (localStream) localStream.getTracks().forEach(track => track.stop());
    if (pc.current) pc.current.close();
    setCallStatus('idle');
    setLocalStream(null);
    setRemoteStream(null);
    setCallData(null);
  };

  const copyUid = () => {
    if (!user?.uid) return;
    navigator.clipboard.writeText(user.uid);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-8 space-y-6">
          <div className="text-center">
            <div className="inline-flex p-4 bg-emerald-100 rounded-2xl text-emerald-600 mb-4">
              <MessageSquare size={40} />
            </div>
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">{isLogin ? 'Welcome Back' : 'Create Account'}</h1>
            <p className="text-slate-500 text-sm mt-2">{isLogin ? 'Log in to start chatting' : 'Join and connect with friends'}</p>
          </div>
          <form onSubmit={handleAuth} className="space-y-4">
            {!isLogin && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600 ml-1">DISPLAY NAME</label>
                <div className="relative">
                  <UserCircle className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                  <input required type="text" placeholder="e.g. Alex" className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
                </div>
              </div>
            )}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 ml-1">EMAIL</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                <input required type="email" placeholder="you@example.com" className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-600 ml-1">PASSWORD</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                <input required type="password" placeholder="Min. 6 characters" className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-emerald-500 outline-none transition-all" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            </div>
            {error && <div className="flex items-center gap-2 text-red-600 text-xs font-semibold bg-red-50 p-3 rounded-xl border border-red-100"><AlertCircle size={16} /><p>{error}</p></div>}
            <button disabled={authLoading} type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold py-4 rounded-2xl transition-all shadow-lg active:scale-95">{authLoading ? 'Please wait...' : (isLogin ? 'Log In' : 'Get Started')}</button>
          </form>
          <div className="text-center pt-2">
            <button onClick={() => { setIsLogin(!isLogin); setError(null); }} className="text-emerald-600 text-sm font-bold hover:text-emerald-700 transition-colors">{isLogin ? "New here? Create an account" : "Already have an account? Log In"}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-slate-100 text-slate-800 overflow-hidden relative font-sans">
      {/* Sidebar */}
      <div className={`w-full md:w-80 lg:w-96 flex flex-col bg-white border-r border-slate-200 transition-all ${activeChat ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-emerald-600 text-white shadow-md">
          <div className="flex items-center gap-3 overflow-hidden">
            <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`} className="h-10 w-10 min-w-[40px] rounded-full border-2 border-white/30" alt="Avatar" />
            <div className="hidden sm:block truncate">
              <h2 className="font-bold truncate">{user.email?.split('@')[0] || "User"}</h2>
              <div className="flex items-center gap-1"><div className="h-2 w-2 bg-emerald-300 rounded-full animate-pulse"></div><p className="text-[10px] text-emerald-100 font-medium">ONLINE</p></div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setShowAddContact(true)} className="p-2 hover:bg-white/20 rounded-xl transition-colors"><UserPlus size={20} /></button>
            <button onClick={handleLogout} className="p-2 hover:bg-white/20 rounded-xl transition-colors"><LogOut size={20} /></button>
          </div>
        </div>
        <div className="p-4 bg-slate-50 border-b border-slate-200">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">MY CHAT ID</p>
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl p-2.5 shadow-sm">
            <code className="text-[10px] text-slate-500 truncate flex-1 font-mono select-all">{user.uid}</code>
            <button onClick={copyUid} className="text-emerald-600 hover:bg-emerald-50 p-1.5 rounded-lg transition-colors">{copySuccess ? <CheckCircle2 size={18} /> : <Copy size={18} />}</button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {contacts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-300 p-8 text-center"><div className="p-4 bg-slate-50 rounded-full mb-4"><User size={40} className="opacity-30" /></div><p className="text-sm font-medium">No contacts yet</p></div>
          ) : (
            contacts.map((contact) => (
              <button key={contact.uid} onClick={() => setActiveChat(contact)} className={`w-full flex items-center gap-4 p-4 hover:bg-slate-50 transition-all border-b border-slate-50 text-left group ${activeChat?.uid === contact.uid ? 'bg-emerald-50' : ''}`}>
                <div className="relative"><img src={contact.photoURL} className="h-12 w-12 rounded-full border border-slate-200 shadow-sm" alt="" /><div className="absolute bottom-0 right-0 h-3.5 w-3.5 bg-emerald-500 border-2 border-white rounded-full"></div></div>
                <div className="flex-1 min-w-0"><h3 className="font-bold text-slate-800 truncate">{contact.displayName}</h3><p className="text-xs text-slate-400 truncate mt-0.5">Click to chat</p></div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className={`flex-1 flex flex-col bg-white transition-all ${!activeChat ? 'hidden md:flex' : 'flex'}`}>
        {activeChat ? (
          <>
            <div className="p-4 border-b border-slate-200 flex items-center gap-4 bg-white sticky top-0 z-20 shadow-sm">
              <button onClick={() => setActiveChat(null)} className="md:hidden p-2 -ml-2 hover:bg-slate-100 rounded-full text-slate-500"><X size={20} /></button>
              <img src={activeChat.photoURL} className="h-10 w-10 rounded-full shadow-sm" alt="" />
              <div className="flex-1">
                <h2 className="font-bold text-slate-800">{activeChat.displayName}</h2>
                <p className="text-[10px] text-emerald-500 font-bold uppercase tracking-wider">Active Now</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => startCall('audio')} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-full transition-colors"><Phone size={22} /></button>
                <button onClick={() => startCall('video')} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-full transition-colors"><Video size={24} /></button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-slate-50/50">
              {messages.map((msg) => (
                <div key={msg.id} className={`flex ${msg.senderId === user.uid ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] md:max-w-[70%] px-4 py-2.5 rounded-2xl shadow-sm ${msg.senderId === user.uid ? 'bg-emerald-600 text-white rounded-tr-none' : 'bg-white text-slate-800 border border-slate-200 rounded-tl-none'}`}>
                    {msg.attachment && (
                      <div className="mb-2">
                        {msg.attachment.type.startsWith('image/') ? (
                          <img src={msg.attachment.data} alt="Attachment" className="rounded-xl max-h-60 w-auto object-cover border border-black/10" />
                        ) : (
                          <div className="flex items-center gap-3 p-3 bg-black/5 rounded-xl border border-black/5">
                            <FileText size={24} className={msg.senderId === user.uid ? 'text-emerald-100' : 'text-slate-400'} />
                            <div className="flex-1 overflow-hidden">
                              <p className="text-xs font-bold truncate">{msg.attachment.name}</p>
                            </div>
                            <a href={msg.attachment.data} download={msg.attachment.name} className="p-1.5 bg-black/10 rounded-lg hover:bg-black/20 transition-colors">
                              <Download size={16} />
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                    {msg.text && <p className="text-sm whitespace-pre-wrap break-words">{msg.text}</p>}
                    <p className={`text-[10px] mt-1.5 font-medium ${msg.senderId === user.uid ? 'text-emerald-200/80 text-right' : 'text-slate-400 text-left'}`}>{msg.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                </div>
              ))}
              <div ref={scrollRef} />
            </div>

            <form onSubmit={sendMessage} className="p-4 border-t border-slate-200 flex items-center gap-3 bg-white">
              <div className="flex gap-1">
                <button type="button" onClick={() => fileInputRef.current.click()} className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-slate-50 rounded-full transition-all"><Paperclip size={20} /></button>
                <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
              </div>
              <input value={newMessage} onChange={(e) => setNewMessage(e.target.value)} placeholder="Type your message..." className="flex-1 bg-slate-100 border-none focus:ring-2 focus:ring-emerald-500 rounded-2xl px-5 py-3.5 text-sm outline-none" />
              <button type="submit" disabled={!newMessage.trim()} className="p-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-2xl transition-all shadow-lg active:scale-95"><Send size={20} /></button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center"><div className="w-24 h-24 bg-emerald-50 rounded-full flex items-center justify-center mb-6"><MessageSquare size={48} className="text-emerald-200" /></div><h2 className="text-2xl font-bold text-slate-700 mb-2">WhatsApp Web</h2><p className="max-w-xs text-slate-400">Secure messages, file sharing, and HD video calls. Start a conversation today.</p></div>
        )}
      </div>

      {/* Call UI Overlays */}
      {callStatus !== 'idle' && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/95 backdrop-blur-xl p-0 md:p-6 overflow-hidden">
          <div className={`w-full h-full max-w-4xl relative ${callType === 'video' ? 'bg-black' : 'bg-white/5 border border-white/20'} md:rounded-[40px] shadow-2xl overflow-hidden flex flex-col items-center justify-center animate-in zoom-in duration-300`}>
            
            {/* Remote Video (Background in Video Mode) */}
            {callType === 'video' && remoteStream && (
              <video ref={remoteVideoRef} autoPlay playsInline className="absolute inset-0 w-full h-full object-cover" />
            )}

            {/* Calling Details Overlay */}
            <div className={`relative z-10 flex flex-col items-center space-y-6 ${callType === 'video' && callStatus === 'active' ? 'opacity-0 hover:opacity-100 transition-opacity p-8 bg-gradient-to-t from-black/60 to-transparent absolute bottom-0 w-full' : ''}`}>
              <div className="relative group">
                <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${callStatus === 'incoming' ? callData?.callerId : activeChat?.uid}`} className={`h-32 w-32 rounded-full border-4 border-emerald-500 shadow-2xl transition-transform ${callType === 'video' && callStatus === 'active' ? 'hidden' : ''}`} alt="" />
                {callStatus !== 'active' && <div className="absolute inset-0 rounded-full animate-ping border-2 border-emerald-400/50"></div>}
              </div>
              
              <div className="text-center text-white">
                <h3 className="text-3xl font-bold tracking-tight mb-2">{callStatus === 'incoming' ? callData?.callerName : activeChat?.displayName}</h3>
                <p className="text-emerald-400 font-bold tracking-[0.2em] uppercase text-xs animate-pulse">
                  {callStatus === 'calling' && `Ringing (${callType} call)...`}
                  {callStatus === 'incoming' && `Incoming ${callType} Call`}
                  {callStatus === 'active' && `On ${callType} Call`}
                </p>
              </div>
            </div>

            {/* Local Video Preview (Floating) */}
            {callType === 'video' && localStream && (
              <div className={`absolute top-6 right-6 w-32 md:w-48 aspect-[3/4] rounded-2xl overflow-hidden border-2 border-white/20 shadow-2xl z-20 transition-all ${callStatus === 'incoming' ? 'opacity-0' : 'opacity-100'}`}>
                <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <div className="absolute bottom-2 left-2 px-1.5 py-0.5 bg-black/40 rounded text-[10px] text-white font-bold backdrop-blur-sm">You</div>
              </div>
            )}

            {/* Call Controls */}
            <div className="absolute bottom-12 flex items-center justify-center gap-6 z-30">
              {callStatus === 'incoming' && (
                <button onClick={acceptCall} className="p-6 bg-emerald-500 hover:bg-emerald-600 rounded-full shadow-2xl shadow-emerald-500/40 transition-all hover:scale-110 active:scale-95 group">
                  <Phone size={32} className="text-white group-hover:animate-bounce" />
                </button>
              )}
              <button onClick={endCall} className="p-6 bg-red-500 hover:bg-red-600 rounded-full shadow-2xl shadow-red-500/40 transition-all hover:scale-110 active:scale-95 group">
                <PhoneOff size={32} className="text-white" />
              </button>
              
              {/* Extra Controls during active call */}
              {callStatus === 'active' && (
                <>
                  <button className="p-4 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-md transition-colors"><Mic size={24} /></button>
                  {callType === 'video' && <button className="p-4 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-md transition-colors"><VideoOff size={24} /></button>}
                </>
              )}
            </div>
            
            <audio ref={localAudioRef} autoPlay muted className="hidden" />
            <audio ref={remoteAudioRef} autoPlay className="hidden" />
          </div>
        </div>
      )}

      {/* Add Friend Modal */}
      {showAddContact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden p-6 space-y-5 animate-in slide-in-from-bottom duration-300">
            <div className="flex items-center justify-between"><h3 className="text-xl font-bold text-slate-800">Add Friend</h3><button onClick={() => { setShowAddContact(false); setError(null); }} className="p-2 hover:bg-slate-100 rounded-full"><X size={20} /></button></div>
            <div className="space-y-2"><label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">Friend's Unique ID</label><input value={searchId} onChange={(e) => setSearchId(e.target.value)} placeholder="e.g. 5jK8u..." className="w-full border-2 border-slate-100 bg-slate-50 rounded-2xl px-4 py-3 text-sm focus:border-emerald-500 focus:bg-white outline-none transition-all font-mono" /></div>
            {error && <div className="p-3 bg-red-50 rounded-xl flex items-center gap-2 text-red-600 text-xs font-bold"><AlertCircle size={14} />{error}</div>}
            <button onClick={addContact} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-4 rounded-2xl shadow-lg transition-all active:scale-95">Find & Add Friend</button>
          </div>
        </div>
      )}

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
        
        @keyframes pulse-custom {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.05); opacity: 0.8; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
};

export default App;
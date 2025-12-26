import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // 🔥 MUST MATCH GITHUB REPO NAME
  base: "/chatting-app/",

  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "pwa-192x192.png",
        "pwa-512x512.png",
        "favicon.ico"
      ],
      manifest: {
        name: "chatting-app",
        short_name: "chatting-app",
        description: "chatting-app PWA built with Vite + React",
        theme_color: "#0f172a",
        background_color: "#ffffff",
        display: "standalone",

        // 🔥 MUST MATCH base
        start_url: "/chatting-app/",
        scope: "/chatting-app/",

        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png"
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png"
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          }
        ]
      }
    })
  ]
});

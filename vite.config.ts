import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// La app de React vive en web/. Se compila a web/dist y el servidor Fastify
// la sirve como estáticos en producción. En desarrollo, Vite proxya /api al servidor.
export default defineConfig({
  root: "web",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Le build est déposé dans ../pb_public : PocketBase sert l'app et l'API.
export default defineConfig({
  plugins: [react()],
  build: { outDir: "../pb_public", emptyOutDir: true },
  server: { proxy: { "/api": "http://127.0.0.1:8090" } },
});

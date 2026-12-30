import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:5768",
      "/composition": "http://127.0.0.1:5768",
      "/__hyperlayer": "http://127.0.0.1:5768",
      "/ws": {
        target: "ws://127.0.0.1:5768",
        ws: true,
      },
    },
  },
});

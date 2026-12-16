import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev server runs on 5173 (matches docker-compose + the API's CORS allowlist).
// VITE_API_URL points the client at the backend (default: local dev API).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
});

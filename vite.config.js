import { defineConfig } from "vite";
const local = {
  host: "127.0.0.1",
  port: 5178,
  strictPort: true,
  proxy: {
    "/api": {
      target: process.env.RTC_URL || "http://127.0.0.1:18080",
      changeOrigin: true,
    },
  },
};
export default defineConfig({ server: local, preview: local });

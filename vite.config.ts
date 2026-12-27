import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import solid from "vite-plugin-solid";

const host = process.env.TAURI_DEV_HOST;

/** `pnpm dev:mock`: loads the in-memory backend ahead of the app. */
const mockBackend: Plugin = {
  name: "mock-backend",
  apply: (_config, { command, mode }) => command === "serve" && mode === "mock",
  transformIndexHtml: () => [
    {
      tag: "script",
      attrs: { type: "module", src: "/src/mock/main.ts" },
      injectTo: "head-prepend",
    },
  ],
};

// https://vite.dev/config/
export default defineConfig(async () => ({
  plugins: [solid(), mockBackend],

  resolve: {
    alias: {
      "~": path.resolve(__dirname, "./src"),
    },
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));

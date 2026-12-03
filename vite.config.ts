import { defineConfig } from "vite";

export default defineConfig({
  build: { rollupOptions: { input: { game: "index.html", lab: "lab.html" } } },
  optimizeDeps: { exclude: ["@babylonjs/havok"] },
  base: process.env.VITE_BASE_PATH ?? "./",
});

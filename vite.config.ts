import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: { exclude: ["@babylonjs/havok"] },
  base: process.env.VITE_BASE_PATH ?? "./",
});

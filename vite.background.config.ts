import { defineConfig } from "vite";

export default defineConfig({
  build: {
    emptyOutDir: false,
    outDir: "build/chrome",
    lib: {
      entry: "src/background/index.ts",
      name: "LabelerBackground",
      formats: ["iife"],
      fileName: () => "background.js",
    },
  },
});

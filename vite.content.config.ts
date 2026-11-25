import { defineConfig } from "vite";

export default defineConfig({
  build: {
    emptyOutDir: false,
    outDir: "build/chrome",
    lib: {
      entry: "src/content/index.ts",
      name: "LabelerContent",
      formats: ["iife"],
      fileName: () => "content.js",
    },
  },
});

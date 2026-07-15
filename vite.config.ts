import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  root: ".",
  appType: "mpa",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        butik: resolve(__dirname, "butik.html"),
        produkt: resolve(__dirname, "produkt.html"),
        tack: resolve(__dirname, "tack.html"),
      },
    },
  },
});

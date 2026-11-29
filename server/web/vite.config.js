import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Stamps the service worker with a build id and the list of built assets to precache,
// so the app shell works offline right after the first visit and old caches are dropped.
const swManifest = () => ({
  name: "sw-manifest",
  apply: "build",
  closeBundle() {
    const dist = path.resolve(import.meta.dirname, "dist");
    const assets = fs.readdirSync(path.join(dist, "assets")).filter((f) => !f.includes("pdf.worker")).map((f) => `/assets/${f}`);
    const sw = path.join(dist, "sw.js");
    fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace("__BUILD_ID__", String(Date.now())).replace("[/*__ASSETS__*/]", JSON.stringify(assets)));
  },
});

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss(), swManifest()],
  build: { outDir: "dist", emptyOutDir: true, chunkSizeWarningLimit: 1600, target: ["es2022", "safari16"] },
});

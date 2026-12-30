import releaseInfo from "../release.json";
import { defineConfig } from "vite";
import tailwind from "@tailwindcss/vite";
import { existsSync } from "node:fs";

export default defineConfig(({ isPreview }) => {
  if (isPreview && existsSync(".env")) process.loadEnvFile(".env");
  const port = Number(isPreview ? process.env.SHOWCASE_PORT ?? 4173 : 4173);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error("SHOWCASE_PORT must be an integer in 1024..65535");
  }
  return {
    base: "./",
    publicDir: false,
    envDir: false,
    plugins: [tailwind()],
    define: {
      __VV_VERSION_NAME__: JSON.stringify(releaseInfo.demo),
      __VV_VERSION_CODE__: String(releaseInfo.versionCode),
      "import.meta.env.VITE_STATIC_MODE": JSON.stringify("true"),
    },
    preview: { host: "127.0.0.1", port, strictPort: true },
    build: { sourcemap: false, outDir: "dist", emptyOutDir: true },
  };
});

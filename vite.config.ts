import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
export default defineConfig({
  plugins: [tailwindcss()],
  resolve: { alias: { "@": resolve("src"), "@voidex/shared": resolve("shared/index.ts") } },
  server: { host: "127.0.0.1" },
});

import type { NextConfig } from "next";

// Docker and GitHub Pages build a static export (EXPORT=1). The platform preview runs the normal server build.
// EXPO_BASE_URL / NEXT_PUBLIC_BASE_PATH: "" for Docker (served at /), "/khatavaani" for GitHub Pages.
const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? process.env.EXPO_BASE_URL ?? "").replace(/\/$/, "");
const isExport = process.env.EXPORT === "1";

const nextConfig: NextConfig = {
  ...(isExport ? { output: "export" as const, images: { unoptimized: true } } : {}),
  ...(base ? { basePath: base, assetPrefix: base } : {}),
  env: { NEXT_PUBLIC_BASE_PATH: base },
  // The microphone must be allowed for this origin (microphone=() would silently kill voice input).
  ...(isExport ? {} : { async headers() { return [{ source: "/(.*)", headers: [{ key: "Permissions-Policy", value: "microphone=(self), camera=()" }] }]; } }),
};

export default nextConfig;

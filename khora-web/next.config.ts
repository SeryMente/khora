import type { NextConfig } from "next";
import { captureNetlifyBuild } from "./lib/release-identity";
const nextConfig: NextConfig = {
  env: captureNetlifyBuild(process.env),
  serverExternalPackages: ["pg", "pg-native", "pg-pool", "pg-connection-string", "pgpass", "ffmpeg-static"],
  outputFileTracingIncludes: { "/api/dictado": ["./node_modules/ffmpeg-static/**"], "/api/audio/*/mp3": ["./node_modules/ffmpeg-static/**"], "/api/transcribir/dialogo/master": ["./node_modules/ffmpeg-static/**"] },
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
};
export default nextConfig;

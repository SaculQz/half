import type { NextConfig } from "next";
import { SIMULATOR } from "./src/lib/features";

const config: NextConfig = {
  async redirects() { return [{ source: "/play/profile", destination: "/profile", permanent: false }, ...(SIMULATOR ? [] : [{ source: "/simulator/:path*", destination: "/", permanent: false }])]; },
  poweredByHeader: false,
  // The bundled snapshot is read at runtime when Supabase is not configured.
  outputFileTracingIncludes: { "/**": ["./data/snapshot/**/*.json", "./data/history/*.json", "./data/bank.json"] },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
    ] }];
  },
};
export default config;

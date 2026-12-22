import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // The bundled snapshot is read at runtime when Supabase is not configured.
  outputFileTracingIncludes: { "/**": ["./data/snapshot/**/*.json", "./public/history/teams.json", "./data/bank.json"] },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
    ] }];
  },
};
export default config;

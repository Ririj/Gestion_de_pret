import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Une photo de document peut atteindre 8 Mo.
  experimental: { serverActions: { bodySizeLimit: "9mb" } },
  serverExternalPackages: ["@node-rs/argon2", "pdfkit"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=()" },
        ],
      },
    ];
  },
};
export default config;

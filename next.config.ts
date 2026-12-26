import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: [
    "pdfkit",
    "tesseract.js",
    "unpdf",
    "@napi-rs/canvas",
    "heic-convert",
    "heic-decode",
    "libheif-js",
  ],
  async redirects() {
    return [
      { source: "/compliance/documents", destination: "/documents", permanent: false },
      { source: "/reports/extraction", destination: "/documents", permanent: false },
      { source: "/compliance/verification", destination: "/documents", permanent: false },
      { source: "/chauffeur-intelligence", destination: "/drivers", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/",
        has: [{ type: "host", value: "profile.vantage-lane.com" }],
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/driver-profile",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        source: "/driver-profile/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
    ];
  },
};

export default nextConfig;

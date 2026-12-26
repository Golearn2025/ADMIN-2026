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

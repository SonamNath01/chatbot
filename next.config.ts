import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://*.razorpay.com${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.razorpay.com https://image.tmdb.org",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  `connect-src 'self' https://*.razorpay.com${dev ? " ws: wss:" : ""}`,
  "frame-src https://*.razorpay.com https://www.youtube-nocookie.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://api.razorpay.com",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      'microphone=(self), geolocation=(self), camera=(), usb=(), payment=(self "https://api.razorpay.com")',
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ...(dev
    ? []
    : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "image.tmdb.org", pathname: "/t/p/**" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const embed = [
      {
        key: "Content-Security-Policy",
        value: csp.replace("frame-ancestors 'none'", "frame-ancestors *"),
      },
      ...securityHeaders.filter(
        (h) => h.key !== "X-Frame-Options" && h.key !== "Content-Security-Policy",
      ),
    ];
    return [
      { source: "/", headers: securityHeaders },
      { source: "/:path((?!embed(?:/|$)).*)", headers: securityHeaders },
      { source: "/embed/:path*", headers: embed },
      { source: "/maxi.js", headers: [{ key: "Cache-Control", value: "public, max-age=3600" }] },
    ];
  },
};

export default nextConfig;

import type { NextConfig } from "next";
import { csp } from "./src/lib/csp";

const dev = process.env.NODE_ENV === "development";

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

/** Staff scan tickets with the camera; guests never need it. */
const adminHeaders = securityHeaders
  .filter((h) => h.key === "Permissions-Policy")
  .map((h) => ({ ...h, value: h.value.replace("camera=()", "camera=(self)") }));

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
        value: csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
      },
      ...securityHeaders.filter(
        (h) => h.key !== "X-Frame-Options" && h.key !== "Content-Security-Policy",
      ),
    ];
    return [
      { source: "/", headers: securityHeaders },
      { source: "/:path((?!embed(?:/|$)).*)", headers: securityHeaders },
      { source: "/admin/:path*", headers: adminHeaders },
      { source: "/embed/:path*", headers: embed },
      { source: "/maxi.js", headers: [{ key: "Cache-Control", value: "public, max-age=3600" }] },
    ];
  },
};

export default nextConfig;

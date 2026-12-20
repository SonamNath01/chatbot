const dev = process.env.NODE_ENV === "development";

/** The site-wide Content-Security-Policy. The embed swaps in its own frame-ancestors (proxy.ts). */
export const csp = [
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

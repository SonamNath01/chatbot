/** Lets managers add the admin to their phone's home screen and open it like an app. */
export function GET() {
  return Response.json(
    {
      name: "Max Cinema Admin",
      short_name: "Max Admin",
      start_url: "/admin",
      scope: "/admin",
      display: "standalone",
      background_color: "#0a0a09",
      theme_color: "#0a0a09",
      icons: [192, 512].map((s) => ({
        src: `/admin/app-icon/${s}`,
        sizes: `${s}x${s}`,
        type: "image/png",
        purpose: "any maskable",
      })),
      shortcuts: [
        { name: "Inbox", url: "/admin/inbox" },
        { name: "Seat heatmap", url: "/admin/heatmap" },
        { name: "Daily report", url: "/admin/daily-report" },
      ],
    },
    {
      headers: {
        "content-type": "application/manifest+json",
        "cache-control": "public, max-age=3600",
      },
    },
  );
}

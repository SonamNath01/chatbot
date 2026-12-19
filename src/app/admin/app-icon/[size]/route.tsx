import { ImageResponse } from "next/og";

/** The pause mark on the house black, at 192 or 512 px. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/app-icon/[size]">) {
  const size = (await ctx.params).size === "512" ? 512 : 192;
  const bar = {
    width: size * 0.09,
    height: size * 0.3,
    background: "#0a0a09",
    borderRadius: size * 0.02,
  };
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#0a0a09",
      }}
    >
      <div
        style={{
          width: size * 0.56,
          height: size * 0.56,
          borderRadius: size * 0.15,
          background: "#f3b65b",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: size * 0.09,
        }}
      >
        <div style={bar} />
        <div style={bar} />
      </div>
    </div>,
    { width: size, height: size, headers: { "cache-control": "public, max-age=86400" } },
  );
}

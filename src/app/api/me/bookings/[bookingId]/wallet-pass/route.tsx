import { ImageResponse } from "next/og";
import { currentPhone } from "@/lib/account/session";
import {
  appleWalletReady,
  applePassFiles,
  applePassJson,
  googleWalletClaims,
  googleWalletReady,
  googleWalletSaveUrl,
  signManifest,
  zip,
} from "@/lib/account/wallet-pass";
import { canAccessBooking } from "@/lib/booking/access";
import { getBookingView } from "@/lib/booking/lookup";
import { HttpError, rateLimit, route } from "@/lib/http";

async function mark(size: number) {
  const bar = {
    width: size * 0.09,
    height: size * 0.3,
    background: "#0a0a09",
    borderRadius: size * 0.02,
  };
  const img = new ImageResponse(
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
          width: size * 0.7,
          height: size * 0.7,
          borderRadius: size * 0.18,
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
    { width: size, height: size },
  );
  return Buffer.from(await img.arrayBuffer());
}

/**
 * Wallet passes. `?type=google` redirects to the signed "Save to Google Wallet" link; `?type=apple`
 * returns a signed .pkpass. Without issuer keys both answer 501 with the exact payload that would be signed.
 */
export const GET = route(
  async (req: Request, ctx: RouteContext<"/api/me/bookings/[bookingId]/wallet-pass">) => {
    await rateLimit("wallet-pass", 30, 600);
    const { bookingId } = await ctx.params;
    const url = new URL(req.url);
    const { booking, allowed } = await canAccessBooking(bookingId, url.searchParams.get("t"));
    const phone = await currentPhone();
    if (!booking || !(allowed || (phone && booking.contactPhone === phone)))
      throw new HttpError(404, "NOT_FOUND", "We couldn't find that booking.");
    const v = await getBookingView(bookingId);
    if (!v || v.status !== "paid")
      throw new HttpError(409, "NOT_PAID", "Only confirmed tickets go in a wallet.");

    if (url.searchParams.get("type") === "google") {
      const save = googleWalletSaveUrl(v);
      if (save) return Response.redirect(save, 302);
      return Response.json(
        {
          error: { code: "NOT_CONFIGURED", message: "Google Wallet isn't switched on yet." },
          unsigned: googleWalletClaims(v),
        },
        { status: 501 },
      );
    }
    if (!appleWalletReady())
      return Response.json(
        {
          error: { code: "NOT_CONFIGURED", message: "Apple Wallet isn't switched on yet." },
          unsigned: applePassJson(v),
        },
        { status: 501 },
      );
    const icon = await mark(58);
    const files = applePassFiles(v, {
      "icon.png": await mark(29),
      "icon@2x.png": icon,
      "logo.png": icon,
    });
    const pkpass = zip({ ...files, signature: signManifest(files["manifest.json"]) });
    return new Response(new Uint8Array(pkpass), {
      headers: {
        "content-type": "application/vnd.apple.pkpass",
        "content-disposition": `attachment; filename="${v.code}.pkpass"`,
      },
    });
  },
);

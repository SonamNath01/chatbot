const REQUIRED = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "TICKET_SIGNING_SECRET",
  "NEXT_PUBLIC_APP_URL",
];
const SECRETS = ["BETTER_AUTH_SECRET", "TICKET_SIGNING_SECRET", "CRON_SECRET"];
const RAZORPAY = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"];

export function register() {
  if (process.env.NODE_ENV !== "production") return;
  const problems = [
    ...REQUIRED.filter((k) => !process.env[k]).map((k) => `${k} is not set`),
    ...SECRETS.filter(
      (k) =>
        process.env[k] && (process.env[k].length < 32 || process.env[k].startsWith("change-me")),
    ).map((k) => `${k} must be a random value of 32+ characters (openssl rand -hex 32)`),
    ...(RAZORPAY.some((k) => process.env[k])
      ? RAZORPAY.filter((k) => !process.env[k]).map(
          (k) => `${k} is not set (Razorpay needs all three)`,
        )
      : []),
  ];
  if (problems.length)
    throw new Error(
      `Max Cinema cannot start. Fix these environment variables (see DEPLOY.md):\n- ${problems.join("\n- ")}`,
    );
}

export async function onRequestError(
  err: unknown,
  request: { method: string },
  context: { routeType: string; routePath: string },
) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logError } = await import("@/lib/http");
  await logError(
    `next-${context.routeType}`,
    err,
    `${request.method} ${context.routePath}`,
    (err as { digest?: string })?.digest,
  );
}

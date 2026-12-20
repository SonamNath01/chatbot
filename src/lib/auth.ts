import "server-only";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, phoneNumber } from "better-auth/plugins";
import { Resend } from "resend";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { rateLimit } from "@/lib/http";
import { sendOtpOnWhatsApp } from "@/lib/whatsapp/otp";

async function deliverOtp(kind: "phone" | "email", to: string, code: string) {
  if (kind === "phone" && (await sendOtpOnWhatsApp(to, code).catch(() => false))) return;
  if (kind === "email" && process.env.RESEND_API_KEY) {
    await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: process.env.EMAIL_FROM ?? "Max Cinema <tickets@maxcinema.in>",
      to,
      subject: `${code} is your Max Cinema sign-in code`,
      text: `Your Max Cinema code is ${code}. It expires in 5 minutes. If you didn't ask for it, ignore this email.`,
    });
    return;
  }
  if (process.env.NODE_ENV !== "production")
    console.info(`[dev otp] ${kind} ${to.slice(0, 4)}… → ${code}`);
}

const SEND = [
  "/phone-number/send-otp",
  "/email-otp/send-verification-otp",
  "/phone-number/request-password-reset",
  "/email-otp/request-password-reset",
  "/email-otp/request-email-change",
];
const VERIFY = [
  "/phone-number/verify",
  "/sign-in/phone-number",
  "/sign-in/email-otp",
  "/sign-in/email",
  "/email-otp/verify-email",
  "/email-otp/check-verification-otp",
  "/email-otp/reset-password",
  "/phone-number/reset-password",
];

/** Staff sign in with their password only: an emailed customer code must not open the admin. */
const STAFF_PASSWORD_ONLY = [
  "/sign-in/email-otp",
  "/email-otp/verify-email",
  "/email-otp/reset-password",
  "/sign-in/phone-number",
  "/phone-number/verify",
  "/phone-number/reset-password",
];

/** Account and session changes that a staff session still owing its two-step code must not make. */
const NEEDS_FULL_STAFF_SESSION = [
  "/update-user",
  "/change-password",
  "/change-email",
  "/delete-user",
  "/list-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
];

/** One daily budget of code guesses per mobile or email, shared by the booking code and every Better Auth code path. */
export const capCodeGuessesPerDay = (id: string) =>
  rateLimit(
    "code-guess-day",
    30,
    86400,
    id.includes("@") ? id.trim().toLowerCase() : id.replace(/\D/g, "").slice(-10),
  );

/** Per phone/email limits in Postgres: Better Auth's own limiter is per IP and per instance, so it can't stop OTP brute force on its own. */
const throttleByIdentity = createAuthMiddleware(async (ctx) => {
  if (NEEDS_FULL_STAFF_SESSION.includes(ctx.path) && ctx.headers) {
    const { getStaffGate } = await import("./staff");
    const gate = await getStaffGate(ctx.headers).catch(() => null);
    if (gate && gate.step !== "ok")
      throw new APIError("FORBIDDEN", { message: "Finish the two-step sign-in first." });
  }
  const id = ctx.body?.phoneNumber ?? ctx.body?.email;
  const [bucket, limit] = SEND.includes(ctx.path)
    ? ["auth-send", 5]
    : VERIFY.includes(ctx.path)
      ? ["auth-verify", 10]
      : [];
  if (!bucket || typeof id !== "string") return;
  await Promise.resolve()
    .then(() => rateLimit(bucket, limit!, 900, id.toLowerCase().replace(/[^a-z0-9@.+_-]/g, "")))
    .then(() =>
      bucket === "auth-verify" && ctx.path !== "/sign-in/email" ? capCodeGuessesPerDay(id) : null,
    )
    .catch((e: { status?: number }) => {
      if (e?.status === 429)
        throw new APIError("TOO_MANY_REQUESTS", {
          message: "Too many attempts. Try again later.",
        });
      throw e;
    });
  if (STAFF_PASSWORD_ONLY.includes(ctx.path)) {
    const phone = ctx.body?.phoneNumber;
    const [isStaff] = await db
      .select({ id: schema.staff.userId })
      .from(schema.staff)
      .innerJoin(schema.user, eq(schema.user.id, schema.staff.userId))
      .where(
        typeof phone === "string"
          ? eq(schema.user.phoneNumber, phone)
          : sql`lower(${schema.user.email}) = ${id.toLowerCase()}`,
      )
      .limit(1);
    const staffSession =
      ctx.path === "/phone-number/verify" && ctx.body?.updatePhoneNumber && ctx.headers
        ? await import("./staff").then((m) => m.getStaffGate(ctx.headers!).catch(() => null))
        : null;
    if (isStaff || staffSession)
      throw new APIError("BAD_REQUEST", { message: "Invalid OTP", code: "INVALID_OTP" });
  }
});

/** Staff password sign-ins, good and bad, go to the audit log with the caller's IP. */
const auditStaffSignIn = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/sign-in/email" || typeof ctx.body?.email !== "string") return;
  const [row] = await db
    .select({ userId: schema.staff.userId, role: schema.staff.role })
    .from(schema.staff)
    .innerJoin(schema.user, eq(schema.user.id, schema.staff.userId))
    .where(sql`lower(${schema.user.email}) = ${ctx.body.email.toLowerCase()}`)
    .limit(1);
  if (!row) return;
  await db.insert(schema.auditLog).values({
    actorId: row.userId,
    actorRole: row.role,
    action: ctx.context.newSession ? "staff.sign_in" : "staff.sign_in_failed",
    entity: "staff",
    entityId: row.userId,
    ip: (process.env.VERCEL && ctx.headers?.get("x-real-ip")) || null,
  });
});

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
    .filter(Boolean)
    .map((host) => `https://${host}`),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "customer", input: false },
      preferredLanguage: { type: "string", required: false, input: true },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 300 },
  },
  hooks: { before: throttleByIdentity, after: auditStaffSignIn },
  rateLimit: {
    enabled: process.env.RATE_LIMIT_DISABLED !== "1",
    window: 60,
    max: 30,
    customRules: {
      "/phone-number/send-otp": { window: 60, max: 3 },
      "/email-otp/send-verification-otp": { window: 60, max: 3 },
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
  plugins: [
    phoneNumber({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 5,
      sendOTP: ({ phoneNumber: to, code }) => deliverOtp("phone", to, code),
      signUpOnVerification: {
        getTempEmail: (p) => `${p.replace(/\D/g, "")}@phone.interval.local`,
        getTempName: () => "Guest",
      },
    }),
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      sendVerificationOTP: ({ email, otp }) => deliverOtp("email", email, otp),
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;

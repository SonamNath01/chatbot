import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP, phoneNumber } from "better-auth/plugins";
import { Resend } from "resend";
import { db, schema } from "@/db";
import { sendOtpOnWhatsApp } from "@/lib/whatsapp/otp";

async function deliverOtp(kind: "phone" | "email", to: string, code: string) {
  if (kind === "phone" && (await sendOtpOnWhatsApp(to, code).catch(() => false))) return;
  if (kind === "email" && process.env.RESEND_API_KEY) {
    await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: process.env.EMAIL_FROM ?? "Interval Cinemas <tickets@example.com>",
      to,
      subject: `${code} is your Interval sign-in code`,
      text: `Your Interval code is ${code}. It expires in 5 minutes. If you didn't ask for it, ignore this email.`,
    });
    return;
  }
  if (process.env.NODE_ENV !== "production") console.info(`[dev otp] ${kind} ${to.slice(0, 4)}… → ${code}`);
}

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "customer", input: false },
      preferredLanguage: { type: "string", required: false, input: true },
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24, cookieCache: { enabled: true, maxAge: 300 } },
  rateLimit: { enabled: true, window: 60, max: 30, customRules: { "/phone-number/send-otp": { window: 60, max: 3 }, "/email-otp/send-verification-otp": { window: 60, max: 3 }, "/sign-in/email": { window: 60, max: 5 } } },
  plugins: [
    phoneNumber({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 5,
      sendOTP: ({ phoneNumber: to, code }) => deliverOtp("phone", to, code),
      signUpOnVerification: { getTempEmail: (p) => `${p.replace(/\D/g, "")}@phone.interval.local`, getTempName: () => "Guest" },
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

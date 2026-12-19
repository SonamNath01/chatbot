const REQUIRED = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "TICKET_SIGNING_SECRET",
  "NEXT_PUBLIC_APP_URL",
];
const SECRETS = ["BETTER_AUTH_SECRET", "TICKET_SIGNING_SECRET"];

export function register() {
  if (process.env.NODE_ENV !== "production") return;
  const problems = [
    ...REQUIRED.filter((k) => !process.env[k]).map((k) => `${k} is not set`),
    ...SECRETS.filter(
      (k) =>
        process.env[k] && (process.env[k].length < 32 || process.env[k].startsWith("change-me")),
    ).map((k) => `${k} must be a random value of 32+ characters (openssl rand -hex 32)`),
  ];
  if (problems.length)
    throw new Error(
      `Max Cinema cannot start. Fix these environment variables (see DEPLOY.md):\n- ${problems.join("\n- ")}`,
    );
}

import "dotenv/config";
import { execSync } from "node:child_process";

export default function setup() {
  if (!process.env.TEST_DATABASE_URL) return;
  execSync("pnpm exec tsx scripts/migrate.ts --test --reset", { stdio: "inherit" });
}

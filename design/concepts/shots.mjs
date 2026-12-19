import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const out = fileURLToPath(new URL("../../.shots/concepts/", import.meta.url));
const [concept, only] = process.argv.slice(2);
const concepts = concept && concept !== "all" ? [concept] : ["a", "b", "c"];
const screens = only ? only.split(",") : ["home", "film", "seats", "chat"];
const widths = [375, 768, 1440, 1920];

const browser = await chromium.launch();
for (const c of concepts) {
  mkdirSync(out + c, { recursive: true });
  for (const s of screens) {
    for (const w of widths) {
      const page = await browser.newPage({
        viewport: { width: w, height: w < 500 ? 812 : w < 1000 ? 1024 : w < 1600 ? 900 : 1080 },
      });
      const errors = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`file://${root}${c}/${s}.html?demo`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1800);
      await page.screenshot({ path: `${out}${c}/${s}-${w}.png` });
      if (w === 375 || w === 1440)
        await page.screenshot({ path: `${out}${c}/${s}-${w}-full.png`, fullPage: true });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (errors.length || overflow > 0)
        console.log(
          `${c}/${s}@${w}`,
          overflow > 0 ? `overflow ${overflow}px` : "",
          errors.join(" | "),
        );
      await page.close();
    }
  }
}
await browser.close();
console.log("shots in", out);

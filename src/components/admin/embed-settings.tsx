"use client";
import { useState } from "react";
import { saveEmbedOrigins } from "@/app/admin/(panel)/embed/actions";
import { toast } from "@/components/ui/toast";
import { Btn, Field, Input, Panel, Select } from "./ui";
import { useAction } from "./use-action";

const LANGS = [
  ["auto", "Auto"],
  ["en", "English"],
  ["hi", "हिन्दी"],
  ["gu", "ગુજરાતી"],
] as const;
const THEMES = [
  ["auto", "Auto"],
  ["dark", "Dark"],
  ["light", "Light"],
] as const;

export function EmbedSettings({
  origins: saved,
  appUrl,
  canWrite,
}: {
  origins: string[];
  appUrl: string;
  canWrite: boolean;
}) {
  const [origins, setOrigins] = useState(saved);
  const [draft, setDraft] = useState("");
  const [opts, setOpts] = useState({ lang: "auto", theme: "auto", side: "right" });
  const { run, pending, fields } = useAction();
  const dirty = JSON.stringify(origins) !== JSON.stringify(saved);

  const add = () => {
    const v = draft.trim().replace(/\/+$/, "");
    if (!v) return;
    if (!origins.includes(v)) setOrigins([...origins, v]);
    setDraft("");
  };
  const attrs = [
    opts.lang !== "auto" && `data-lang="${opts.lang}"`,
    opts.theme !== "auto" && `data-theme="${opts.theme}"`,
    opts.side !== "right" && `data-side="${opts.side}"`,
  ].filter(Boolean);
  const snippet = `<script src="${appUrl}/maxi.js"${attrs.map((a) => ` ${a}`).join("")} async></script>`;

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-2">
      <Panel title="Sites allowed to show Maxi" meta={`${origins.length} of 20`}>
        <p className="text-ink-2 max-w-prose text-[14px]">
          Browsers refuse to show Maxi on any site not listed here.{" "}
          {appUrl.replace(/^https?:\/\//, "")} itself is always allowed. Changes reach every server
          within 15 seconds.
        </p>
        <ul className="mt-4 flex flex-col" aria-label="Allowed sites">
          {origins.length === 0 && (
            <li className="text-ink-3 border-rule border-y py-3 text-[14px]">
              No client sites yet. Until you add one, Maxi opens only on this site.
            </li>
          )}
          {origins.map((o) => (
            <li
              key={o}
              className="border-rule flex min-h-11 items-center justify-between gap-3 border-b py-1.5"
            >
              <span className="truncate text-[14px]">{o}</span>
              {canWrite && (
                <Btn
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove ${o}`}
                  onClick={() => setOrigins(origins.filter((x) => x !== o))}
                >
                  Remove
                </Btn>
              )}
            </li>
          ))}
        </ul>
        {canWrite && (
          <>
            <form
              className="mt-4 flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
            >
              <Field
                label="Add a site"
                htmlFor="embed-origin"
                hint="The address bar of the client's home page, e.g. https://www.client.in"
                error={fields.origins}
                className="flex-1"
              >
                <Input
                  id="embed-origin"
                  type="url"
                  inputMode="url"
                  placeholder="https://www.client.in"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-invalid={!!fields.origins}
                />
              </Field>
              <Btn type="submit" disabled={!draft.trim()} className="mb-[22px]">
                Add
              </Btn>
            </form>
            <div className="mt-4 flex items-center justify-end gap-2">
              {dirty && <span className="text-caution mr-auto text-[13px]">Unsaved changes</span>}
              <Btn
                variant="primary"
                disabled={!dirty || pending}
                onClick={() =>
                  run(() => saveEmbedOrigins(origins), {
                    success: "Saved. Listed sites can show Maxi now.",
                    onOk: (o) => o && setOrigins(o),
                  })
                }
              >
                {pending ? "Saving…" : "Save sites"}
              </Btn>
            </div>
          </>
        )}
      </Panel>

      <Panel title="Install on the client's site">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Language"
            htmlFor="embed-lang"
            hint="Auto follows the page, then the browser"
          >
            <Select
              id="embed-lang"
              value={opts.lang}
              onChange={(e) => setOpts({ ...opts, lang: e.target.value })}
            >
              {LANGS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Theme" htmlFor="embed-theme" hint="Auto follows the visitor's device">
            <Select
              id="embed-theme"
              value={opts.theme}
              onChange={(e) => setOpts({ ...opts, theme: e.target.value })}
            >
              {THEMES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Corner" htmlFor="embed-side">
            <Select
              id="embed-side"
              value={opts.side}
              onChange={(e) => setOpts({ ...opts, side: e.target.value })}
            >
              <option value="right">Bottom right</option>
              <option value="left">Bottom left</option>
            </Select>
          </Field>
        </div>
        <p className="micro text-ink-2 mt-5">One line, just before &lt;/body&gt;</p>
        <div className="border-rule-strong bg-paper-2 mt-2 flex items-start gap-3 border p-3">
          <code className="min-w-0 flex-1 text-[13px] leading-relaxed [overflow-wrap:anywhere]">
            {snippet}
          </code>
          <Btn
            size="sm"
            onClick={() =>
              navigator.clipboard.writeText(snippet).then(
                () => toast({ title: "Copied the install line", tone: "success" }),
                () => toast({ title: "Couldn't copy. Select the line instead.", tone: "error" }),
              )
            }
          >
            Copy
          </Btn>
        </div>
        <p className="text-ink-2 mt-5 text-[14px]">
          Their own buttons can open Maxi too: <code className="text-[13px]">Maxi.open()</code>,{" "}
          <code className="text-[13px]">Maxi.open(&quot;2 tickets for tonight&quot;)</code> and{" "}
          <code className="text-[13px]">Maxi.close()</code>.
        </p>
        <a
          href="/embed-test.html"
          target="_blank"
          rel="noopener"
          className="text-ink mt-4 inline-block text-[14px] underline underline-offset-4"
        >
          Open the test page
        </a>
      </Panel>
    </div>
  );
}

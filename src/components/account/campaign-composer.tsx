"use client";
import { useState } from "react";
import { sendOfferCampaign } from "@/app/admin/(panel)/campaigns/actions";
import { Btn, EmptyState, Field, Input, Panel, Table, Textarea } from "@/components/admin/ui";
import { useAction } from "@/components/admin/use-action";
import { fmtIST } from "@/lib/time";

const LANGS = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "gu", label: "ગુજરાતી" },
] as const;
type Lang = (typeof LANGS)[number]["id"];
const blank = { en: "", hi: "", gu: "" };

export function CampaignComposer({
  audience,
  history,
}: {
  audience: number;
  history: { id: string; title: string; audience: number; url: string; at: string }[];
}) {
  const [title, setTitle] = useState<Record<Lang, string>>(blank);
  const [body, setBody] = useState<Record<Lang, string>>(blank);
  const [url, setUrl] = useState("/offers");
  const [confirm, setConfirm] = useState(false);
  const { run, pending, fields } = useAction();

  const send = () =>
    run(() => sendOfferCampaign({ title, body, url }), {
      success: `Sending to ${audience} opted-in customers.`,
      onOk: () => {
        setTitle(blank);
        setBody(blank);
        setConfirm(false);
      },
    });

  return (
    <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Panel title="New campaign" meta={`${audience} opted in`}>
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (confirm) send();
            else setConfirm(true);
          }}
        >
          {LANGS.map((l) => (
            <fieldset key={l.id} className="grid gap-3">
              <legend className="mb-2 text-sm font-semibold">{l.label}</legend>
              <Field label="Title" htmlFor={`c-title-${l.id}`} error={fields[`title.${l.id}`]}>
                <Input
                  id={`c-title-${l.id}`}
                  value={title[l.id]}
                  maxLength={60}
                  lang={l.id}
                  onChange={(e) => {
                    setTitle({ ...title, [l.id]: e.target.value });
                    setConfirm(false);
                  }}
                />
              </Field>
              <Field label="Message" htmlFor={`c-body-${l.id}`} error={fields[`body.${l.id}`]}>
                <Textarea
                  id={`c-body-${l.id}`}
                  rows={3}
                  value={body[l.id]}
                  maxLength={300}
                  lang={l.id}
                  onChange={(e) => {
                    setBody({ ...body, [l.id]: e.target.value });
                    setConfirm(false);
                  }}
                />
              </Field>
            </fieldset>
          ))}
          <Field
            label="Link"
            htmlFor="c-url"
            hint="A site path. Each customer gets it in their language."
            error={fields.url}
          >
            <Input id="c-url" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Btn
              type="submit"
              variant={confirm ? "primary" : "outline"}
              disabled={pending || !audience}
            >
              {pending ? "Sending…" : confirm ? `Confirm: send to ${audience}` : "Send campaign"}
            </Btn>
            {confirm && !pending && (
              <Btn type="button" variant="ghost" onClick={() => setConfirm(false)}>
                Cancel
              </Btn>
            )}
          </div>
          {!audience && <p className="text-ink-3 text-sm">No one has opted in to offers yet.</p>}
        </form>
      </Panel>
      <Panel title="Sent">
        {history.length ? (
          <Table>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td>
                    <div className="font-medium">{h.title}</div>
                    <div className="text-ink-3 text-xs">
                      {fmtIST(h.at, "d MMM, h:mm a")} · {h.url}
                    </div>
                  </td>
                  <td className="text-right tabular-nums">{h.audience}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState art="inbox" title="No campaigns yet." />
        )}
      </Panel>
    </div>
  );
}

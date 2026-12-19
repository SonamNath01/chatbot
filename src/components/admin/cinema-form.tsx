"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveCinema, type CinemaInput } from "@/app/admin/(panel)/cinemas/actions";
import { Btn, Checkbox, Field, Input, Select, Textarea } from "./ui";
import { useAction } from "./use-action";

type Cinema = Omit<CinemaInput, "id">;

const BLANK: Cinema = {
  name: "",
  slug: "",
  cityId: "",
  shortCode: "",
  address: "",
  lat: "",
  lng: "",
  phone: "",
  openingHours: { open: "09:00", close: "01:30" },
  amenities: [],
  accessibility: [],
  parking: "",
  fnbNote: "",
  heroTone: "#111110",
  active: true,
};

const lines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

export function CinemaForm({
  id,
  initial,
  cities,
  canWrite,
}: {
  id?: string;
  initial?: Cinema;
  cities: { id: string; name: string }[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [c, setC] = useState<Cinema>(initial ?? BLANK);
  const { pending, run, fields } = useAction();
  const set = <K extends keyof Cinema>(k: K, v: Cinema[K]) => setC((p) => ({ ...p, [k]: v }));
  return (
    <form
      className="flex flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveCinema({ ...c, id }), {
          success: id ? "Cinema saved." : "Cinema opened. Add its screens next.",
          onOk: (d) => !id && d && router.replace(`/admin/cinemas/${(d as { id: string }).id}`),
        });
      }}
    >
      <fieldset
        disabled={!canWrite}
        className="[&:disabled_:is(input,textarea,select)]:bg-paper-2 grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Field label="Name" htmlFor="cf-name" error={fields.name} className="sm:col-span-2">
          <Input
            id="cf-name"
            value={c.name}
            required
            onChange={(e) => set("name", e.target.value)}
          />
        </Field>
        <Field
          label="Slug"
          htmlFor="cf-slug"
          error={fields.slug}
          hint={`/en/cinemas/${c.slug || "…"}`}
        >
          <Input
            id="cf-slug"
            value={c.slug}
            required
            className="font-mono"
            onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
          />
        </Field>
        <Field
          label="Short code"
          htmlFor="cf-code"
          error={fields.shortCode}
          hint="Printed on every ticket serial."
        >
          <Input
            id="cf-code"
            value={c.shortCode}
            required
            maxLength={3}
            className="font-mono uppercase"
            onChange={(e) => set("shortCode", e.target.value.toUpperCase())}
          />
        </Field>
        <Field label="City" htmlFor="cf-city" error={fields.cityId}>
          <Select
            id="cf-city"
            value={c.cityId}
            required
            onChange={(e) => set("cityId", e.target.value)}
          >
            <option value="">Choose a city</option>
            {cities.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Address"
          htmlFor="cf-address"
          error={fields.address}
          className="sm:col-span-2 lg:col-span-3"
        >
          <Input
            id="cf-address"
            value={c.address}
            required
            onChange={(e) => set("address", e.target.value)}
          />
        </Field>
        <Field label="Latitude" htmlFor="cf-lat" error={fields.lat}>
          <Input
            id="cf-lat"
            inputMode="decimal"
            value={c.lat}
            required
            className="font-mono"
            onChange={(e) => set("lat", e.target.value)}
          />
        </Field>
        <Field label="Longitude" htmlFor="cf-lng" error={fields.lng}>
          <Input
            id="cf-lng"
            inputMode="decimal"
            value={c.lng}
            required
            className="font-mono"
            onChange={(e) => set("lng", e.target.value)}
          />
        </Field>
        <Field label="Phone" htmlFor="cf-phone" error={fields.phone}>
          <Input
            id="cf-phone"
            type="tel"
            value={c.phone}
            required
            className="font-mono"
            onChange={(e) => set("phone", e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Opens" htmlFor="cf-open" error={fields["openingHours.open"]}>
            <Input
              id="cf-open"
              inputMode="numeric"
              pattern="[0-2][0-9]:[0-5][0-9]"
              placeholder="HH:MM"
              value={c.openingHours.open}
              className="font-mono"
              onChange={(e) => set("openingHours", { ...c.openingHours, open: e.target.value })}
            />
          </Field>
          <Field label="Closes" htmlFor="cf-close" error={fields["openingHours.close"]}>
            <Input
              id="cf-close"
              inputMode="numeric"
              pattern="[0-2][0-9]:[0-5][0-9]"
              placeholder="HH:MM"
              value={c.openingHours.close}
              className="font-mono"
              onChange={(e) => set("openingHours", { ...c.openingHours, close: e.target.value })}
            />
          </Field>
        </div>
        <Field label="Amenities" htmlFor="cf-amen" hint="One per line." className="sm:col-span-2">
          <Textarea
            id="cf-amen"
            rows={5}
            defaultValue={c.amenities.join("\n")}
            onChange={(e) => set("amenities", lines(e.target.value))}
          />
        </Field>
        <Field
          label="Accessibility"
          htmlFor="cf-access"
          hint="One per line. Shown on the cinema page and used by the assistant."
          className="sm:col-span-2"
        >
          <Textarea
            id="cf-access"
            rows={5}
            defaultValue={c.accessibility.join("\n")}
            onChange={(e) => set("accessibility", lines(e.target.value))}
          />
        </Field>
        <Field label="Parking" htmlFor="cf-park" className="sm:col-span-2">
          <Textarea
            id="cf-park"
            rows={3}
            value={c.parking}
            onChange={(e) => set("parking", e.target.value)}
          />
        </Field>
        <Field label="Food & drink note" htmlFor="cf-fnb" className="sm:col-span-2">
          <Textarea
            id="cf-fnb"
            rows={3}
            value={c.fnbNote}
            onChange={(e) => set("fnbNote", e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-6 sm:col-span-2 lg:col-span-4">
          <label className="flex cursor-pointer items-center gap-3 text-[14px]">
            <span
              className="border-rule-strong relative block size-9 border"
              style={{ background: c.heroTone }}
            >
              <input
                type="color"
                aria-label="Hero tone"
                value={c.heroTone}
                onChange={(e) => set("heroTone", e.target.value.toUpperCase())}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
            </span>
            <span>
              Hero tone <span className="text-ink-3 ml-1 font-mono text-[12px]">{c.heroTone}</span>
            </span>
          </label>
          <Checkbox
            label="Open for bookings"
            checked={c.active}
            onChange={(e) => set("active", e.target.checked)}
          />
        </div>
      </fieldset>
      {canWrite && (
        <div className="border-rule mt-6 flex justify-end border-t pt-4">
          <Btn type="submit" variant="primary" disabled={pending}>
            {pending ? "Saving…" : id ? "Save cinema" : "Open cinema"}
          </Btn>
        </div>
      )}
    </form>
  );
}

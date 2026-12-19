import { notFound } from "next/navigation";

export const instant = false;

export function generateStaticParams() {
  return [{ missing: ["_"] }];
}

export default function Missing() {
  notFound();
}

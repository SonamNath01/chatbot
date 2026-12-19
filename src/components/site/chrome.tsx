"use client";
import { usePathname } from "next/navigation";

export function HideOnBooking({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  return /^\/[a-z]{2}\/(book|bookings|pay)(\/|$)/.test(pathname) ? null : children;
}

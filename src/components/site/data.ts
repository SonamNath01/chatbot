import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCinema,
  getFilm,
  listActiveOffers,
  listCinemas,
  listCities,
  listFaqs,
  listFilms,
} from "@/lib/catalog";

export async function cities() {
  "use cache";
  cacheLife("hours");
  cacheTag("cities");
  return listCities();
}

export async function cinemas() {
  "use cache";
  cacheLife("hours");
  cacheTag("cinemas");
  return (await listCinemas()).sort((a, b) => a.city.sort - b.city.sort);
}

export async function cinema(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("cinemas");
  return getCinema(slug);
}

export async function films() {
  "use cache";
  cacheLife("minutes");
  cacheTag("films");
  return listFilms();
}

export async function film(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("films");
  return getFilm(slug);
}

export async function offers() {
  "use cache";
  cacheLife("minutes");
  cacheTag("offers");
  return listActiveOffers();
}

export async function faqs() {
  "use cache";
  cacheLife("hours");
  cacheTag("faqs");
  return listFaqs();
}

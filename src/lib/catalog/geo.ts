export type LatLng = { lat: number; lng: number };

export function haversineKm(a: LatLng, b: LatLng) {
  const r = (x: number) => (x * Math.PI) / 180;
  const h =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Average door-to-door city speed in Gujarat traffic, km/h. */
export const CITY_SPEED_KMH = 22;
const ROAD_FACTOR = 1.3;
const PARK_AND_WALK_MIN = 10;
export const ARRIVE_EARLY_MIN = 20;

/**
 * Travel estimate from straight-line distance. A live traffic API (Google Routes or Mappls)
 * would replace this one function, keeping the same return shape.
 */
export function travelMinutes(km: number, speedKmh = CITY_SPEED_KMH) {
  return Math.ceil((km * ROAD_FACTOR * 60) / speedKmh) + PARK_AND_WALK_MIN;
}

/** When to leave so you're in your seat ARRIVE_EARLY_MIN before the show. */
export function leaveBy(startsAt: Date, km: number, speedKmh = CITY_SPEED_KMH) {
  return new Date(startsAt.getTime() - (travelMinutes(km, speedKmh) + ARRIVE_EARLY_MIN) * 60_000);
}

export const mapsDirections = (lat: number | string, lng: number | string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
export const uberLink = (p: LatLng & { name: string }) =>
  `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${p.lat}&dropoff[longitude]=${p.lng}&dropoff[nickname]=${encodeURIComponent(p.name)}`;
export const olaLink = (p: LatLng) =>
  `https://book.olacabs.com/?drop_lat=${p.lat}&drop_lng=${p.lng}`;

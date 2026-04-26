import tzlookup from "tz-lookup";

export interface LocationResult {
  name: string;
  lat: number;
  lon: number;
  country: string;
  timezone: string;
}

const NOMINATIM = "https://nominatim.openstreetmap.org/search";

export async function searchLocations(query: string): Promise<LocationResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `${NOMINATIM}?format=jsonv2&limit=8&addressdetails=1&q=${encodeURIComponent(
    trimmed,
  )}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Eso App / v1 (esoapp@replit.dev)",
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    throw new Error(`Nominatim error ${res.status}`);
  }
  const data = (await res.json()) as Array<{
    lat: string;
    lon: string;
    display_name: string;
    address?: {
      city?: string;
      town?: string;
      village?: string;
      state?: string;
      country?: string;
      country_code?: string;
    };
    type?: string;
  }>;

  const out: LocationResult[] = [];
  for (const item of data) {
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    let timezone = "UTC";
    try {
      timezone = tzlookup(lat, lon);
    } catch {
      // fall through with UTC
    }
    const city =
      item.address?.city || item.address?.town || item.address?.village || "";
    const state = item.address?.state || "";
    const country = item.address?.country || "";
    const niceParts = [city, state, country].filter(Boolean);
    const name = niceParts.length ? niceParts.join(", ") : item.display_name;
    out.push({
      name,
      lat,
      lon,
      country,
      timezone,
    });
  }
  return out;
}

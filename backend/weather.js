// Current weather for a coordinate, via Open-Meteo (free, no API key).
// Only rounded coordinates are sent upstream, and results are cached for 15 minutes.
const cache = new Map();
const TTL_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 2000; // coordinates are rounded, so this covers the whole planet's busy cells

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const FOG_CODES = new Set([45, 48]);

export const getWeather = async (lat, lon) => {
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  const rl = Math.round(lat * 10) / 10;
  const ro = Math.round(lon * 10) / 10;
  const key = `${rl},${ro}`;

  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL_MS) return hit.data;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${rl}&longitude=${ro}&current=cloud_cover,precipitation,weather_code`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) throw new Error(`open-meteo ${res.status}`);
    const j = await res.json();
    const c = j.current;
    if (!c) throw new Error('no current data');

    const code = c.weather_code;
    let cloud = Math.min(1, Math.max(0, (c.cloud_cover ?? 0) / 100));
    let rain = 0;
    let snow = 0;
    if (SNOW_CODES.has(code)) snow = Math.min(1, 0.55 + c.precipitation / 1.5);
    else if (RAIN_CODES.has(code) || c.precipitation > 0.1) rain = Math.min(1, 0.45 + c.precipitation / 2);
    if (FOG_CODES.has(code)) cloud = Math.max(cloud, 0.75);
    if (rain > 0 || snow > 0) cloud = Math.max(cloud, 0.85);

    const data = {
      cloud: Number(cloud.toFixed(2)),
      rain: Number(rain.toFixed(2)),
      snow: Number(snow.toFixed(2)),
      code,
    };
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value); // evict the oldest
    cache.set(key, { t: Date.now(), data });
    return data;
  } catch (err) {
    console.warn('Weather lookup failed:', err.message);
    return hit ? hit.data : null;
  }
};

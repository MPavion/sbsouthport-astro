import { liveListings } from '../lib/data';
// Compact data for the map page: [slug, name, lat, lng]
export async function GET() {
  const rows = (await liveListings())
    .filter((l) => l.data.lat && l.data.lng)
    .map((l) => [l.id, l.data.name, Number(l.data.lat), Number(l.data.lng)]);
  return new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json' } });
}

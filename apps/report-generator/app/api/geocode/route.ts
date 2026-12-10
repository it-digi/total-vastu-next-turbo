import { NextResponse } from 'next/server';
import { isGenerator } from '../../../lib/auth/user';

export async function GET(request: Request) {
  // Any signed-in customer shares this auth pool; keep third-party lookups for generators.
  if (!(await isGenerator())) return NextResponse.json({ error: 'Report generator access required' }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q');

  if (!query || query.trim().length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const encoded = encodeURIComponent(query.trim());
    // OpenStreetMap Nominatim endpoint with proper headers
    const url = `https://nominatim.openstreetmap.org/search?q=${encoded}&format=json&addressdetails=1&limit=6`;

    const res = await fetch(url, {
      headers: {
        'User-Agent': 'VastuScan-FloorPlan-Analysis/1.0 (https://vastuscan.internal)',
        'Accept-Language': 'en',
      },
      next: { revalidate: 3600 }, // Cache search results for 1 hour
    });

    if (!res.ok) {
      // Fallback: try Photon OpenStreetMap geocoder if Nominatim is rate-limited
      const photonUrl = `https://photon.komoot.io/api/?q=${encoded}&limit=6`;
      const photonRes = await fetch(photonUrl, {
        headers: { 'User-Agent': 'VastuScan-FloorPlan-Analysis/1.0' },
      });

      if (photonRes.ok) {
        const photonData = await photonRes.json();
        const results = (photonData.features || []).map((f: any) => ({
          place_id: f.properties?.osm_id || Math.random(),
          display_name: [f.properties?.name, f.properties?.street, f.properties?.city, f.properties?.country]
            .filter(Boolean)
            .join(', '),
          lat: f.geometry?.coordinates?.[1]?.toString(),
          lon: f.geometry?.coordinates?.[0]?.toString(),
        }));
        return NextResponse.json({ results });
      }

      return NextResponse.json({ results: [] });
    }

    const data = await res.json();
    const results = (data || []).map((item: any) => ({
      place_id: item.place_id,
      display_name: item.display_name,
      lat: item.lat,
      lon: item.lon,
      type: item.type,
      importance: item.importance,
    }));

    return NextResponse.json({ results });
  } catch (error) {
    console.warn('Geocoding error:', error);
    return NextResponse.json({ results: [] });
  }
}

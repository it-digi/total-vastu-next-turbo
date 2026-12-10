import { NextResponse } from 'next/server';
import { DUMMY_CENTROID_RESPONSE } from '../../../lib/centroid/dummy';
import { isGenerator } from '../../../lib/auth/user';

const CENTROID_URL = `${(process.env.AI_API_URL || 'https://ml-api.totalvastu.com').replace(/\/+$/, '')}/centroid`;
const MAX_BYTES = 15 * 1024 * 1024;

/** POST multipart `image` -> forwards to the AI centroid service (same as `curl -F image=@plan.png`). */
export async function POST(request: Request) {
  if (!(await isGenerator())) return NextResponse.json({ error: 'Report generator access required' }, { status: 403 });
  if (process.env.CENTROID_API_MOCK === '1') return NextResponse.json(DUMMY_CENTROID_RESPONSE);

  let image: FormDataEntryValue | null;
  try {
    image = (await request.formData()).get('image');
  } catch {
    return NextResponse.json({ error: 'Expected multipart form data with an "image" field' }, { status: 400 });
  }
  if (!(image instanceof File) || !image.type.startsWith('image/')) {
    return NextResponse.json({ error: '"image" must be an image file' }, { status: 400 });
  }
  if (image.size > MAX_BYTES) return NextResponse.json({ error: 'Image too large (15 MB max)' }, { status: 413 });

  try {
    const body = new FormData();
    body.append('image', image, image.name || 'floorplan.png');
    const res = await fetch(CENTROID_URL, { method: 'POST', body, signal: AbortSignal.timeout(300_000) });
    if (!res.ok) return NextResponse.json({ error: `Centroid service returned ${res.status}` }, { status: 502 });
    return NextResponse.json(await res.json());
  } catch (e) {
    const cause = e instanceof Error ? (e.cause as { code?: string; message?: string } | undefined) : undefined;
    const detail = e instanceof Error ? `${e.message}${cause ? ` (${cause.code ?? cause.message})` : ''}` : String(e);
    console.error('[centroid] upstream call failed:', detail, e instanceof Error ? e.stack : '');
    return NextResponse.json({ error: `Centroid service unreachable: ${detail}` }, { status: 502 });
  }
}

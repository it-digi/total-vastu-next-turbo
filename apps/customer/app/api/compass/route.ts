import { NextResponse } from 'next/server';
import { getUserId } from '../../../lib/auth/user';

const COMPASS_URL = `${(process.env.AI_API_URL || 'https://ml-api.totalvastu.com').replace(/\/+$/, '')}/compass`;
const MAX_BYTES = 10 * 1024 * 1024;

/** POST multipart `image` -> forwards to the AI compass service (same as centroid proxy). */
export async function POST(request: Request) {
  // The AI service is paid and slow: only signed-in customers may spend it (proxy.ts leaves /api open).
  if (!(await getUserId())) return NextResponse.json({ error: 'Please sign in to continue.' }, { status: 401 });

  let image: FormDataEntryValue | null;
  try {
    image = (await request.formData()).get('image');
  } catch {
    return NextResponse.json({ error: 'Expected multipart form data with an "image" field' }, { status: 400 });
  }
  if (!(image instanceof File) || !image.type.startsWith('image/')) {
    return NextResponse.json({ error: '"image" must be an image file' }, { status: 400 });
  }
  if (image.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Image too large (10 MB max)' }, { status: 413 });
  }

  try {
    const body = new FormData();
    body.append('image', image, image.name || 'compass.jpg');
    const res = await fetch(COMPASS_URL, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(300_000),
    });
    if (!res.ok) {
      return NextResponse.json({ error: `Compass service returned ${res.status}` }, { status: res.status >= 400 && res.status < 500 ? res.status : 502 });
    }
    return NextResponse.json(await res.json());
  } catch (e) {
    const cause = e instanceof Error ? (e.cause as { code?: string; message?: string } | undefined) : undefined;
    const detail = e instanceof Error ? `${e.message}${cause ? ` (${cause.code ?? cause.message})` : ''}` : String(e);
    console.error('[compass] upstream call failed:', detail, e instanceof Error ? e.stack : '');
    return NextResponse.json({ error: `Compass service unreachable: ${detail}` }, { status: 502 });
  }
}

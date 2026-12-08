import type { CentroidResponse } from './types';

/** Sends the plan image to our `/api/centroid` route (which proxies the AI service). */
export async function detectCentroid(imageSrc: string): Promise<CentroidResponse> {
  const blob = await (await fetch(imageSrc)).blob();
  const form = new FormData();
  form.append('image', blob, 'floorplan.png');
  const res = await fetch('/api/centroid', { method: 'POST', body: form });
  console.log("Response API",res);
  const data = (await res.json().catch(() => ({}))) as CentroidResponse & { error?: string };
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return assertCentroid(data);
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** The AI service is external: refuse a response that would put NaN / an empty polygon into the plan. */
export function assertCentroid(r: CentroidResponse): CentroidResponse {
  const cs = r?.coordinate_system;
  const okSize = cs && finite(cs.image_width) && cs.image_width > 0 && finite(cs.image_height) && cs.image_height > 0;
  const okBoundary = Array.isArray(r?.boundary) && r.boundary.length >= 3 && r.boundary.every((p) => Array.isArray(p) && finite(p[0]) && finite(p[1]));
  if (!okSize || !okBoundary || !finite(r.centroid?.x) || !finite(r.centroid?.y)) throw new Error('The floor-plan analysis returned unusable data.');
  return r;
}

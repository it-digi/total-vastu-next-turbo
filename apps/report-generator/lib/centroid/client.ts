import type { CentroidResponse } from './types';

/** Sends the plan image to our `/api/centroid` route (which proxies the AI service). */
export async function detectCentroid(imageSrc: string): Promise<CentroidResponse> {
  const blob = await (await fetch(imageSrc)).blob();
  const form = new FormData();
  form.append('image', blob, 'floorplan.png');
  const res = await fetch('/api/centroid', { method: 'POST', body: form });
  const data = (await res.json()) as CentroidResponse & { error?: string };
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

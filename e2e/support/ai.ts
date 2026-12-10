import { URLS } from "./env"

export type CentroidMode = "ok" | "zero-size" | "empty-boundary" | "nan" | "500" | "garbage"

/** Control channel to the AI mock (see ai-mock-server.mjs). */
export const ai = {
  reset: async () => void (await fetch(`${URLS.ai}/__reset`, { method: "POST" })),
  setCentroid: async (centroid: CentroidMode) =>
    void (await fetch(`${URLS.ai}/__control`, { method: "POST", body: JSON.stringify({ centroid }) })),
  calls: async (): Promise<{ compass: number; centroid: number }> => (await fetch(`${URLS.ai}/__calls`)).json(),
}
export type Ai = typeof ai

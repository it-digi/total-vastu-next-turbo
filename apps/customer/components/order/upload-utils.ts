import { goToSignIn } from "../../lib/auth/expired"
export const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"]
export const MAX_BYTES = 10 * 1024 * 1024

export function validateFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return "Please upload a PDF, JPG or PNG file."
  if (file.size > MAX_BYTES) return "File is larger than 10 MB."
  if (file.size === 0) return "That file is empty."
  return null
}

export function isImage(name: string) {
  return /\.(png|jpe?g|webp)$/i.test(name)
}

export const EXTENSION: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
}

export const COMPASS_API_URL = "/api/compass"

export async function detectCompassHeading(
  file: File,
): Promise<{ deg?: number; cardinal?: string; error?: string }> {
  const validTypes = ["image/jpeg", "image/png", "image/webp"]
  if (!validTypes.includes(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    return { error: "Please upload a JPG or PNG image of your compass." }
  }
  if (file.size > MAX_BYTES) {
    return { error: "Image size exceeds 10 MB limit." }
  }

  const formData = new FormData()
  formData.append("image", file, file.name || "compass.jpg")

  let response: Response
  try {
    response = await fetch(COMPASS_API_URL, {
      method: "POST",
      body: formData,
    })
  } catch {
    return { error: "Compass detection service is currently unreachable. Please check your connection and try again." }
  }

  if (!response.ok) {
    if (response.status === 401) await goToSignIn()
    if (response.status >= 400 && response.status < 500) {
      return { error: "Could not process compass image. Please ensure the compass reading is clearly visible." }
    }
    return { error: "Compass analysis service encountered an error. Please try again." }
  }

  let data: Record<string, unknown>
  try {
    data = (await response.json()) as Record<string, unknown>
  } catch {
    return { error: "Invalid response from compass detection service. Please try again." }
  }

  return parseCompassResponse(data)
}

const CARDINALS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]

/** 16-point direction for a heading in [0, 360]. */
export function toCardinal(deg: number) {
  return CARDINALS[Math.round(deg / 22.5) % 16]
}

/** The AI service is external: accept only a finite heading in [0, 360]; anything else is a failed read, not data we store. */
export function parseCompassResponse(data: Record<string, unknown>): { deg?: number; cardinal?: string; error?: string } {
  const deg = typeof data.heading_deg === "number" ? data.heading_deg : typeof data.heading_rounded === "number" ? data.heading_rounded : null
  if (deg === null || !Number.isFinite(deg) || deg < 0 || deg > 360) {
    return { error: "Could not detect compass heading from the image. Please upload a clear photo of the compass." }
  }
  return { deg, cardinal: typeof data.cardinal === "string" ? data.cardinal.trim().toUpperCase() : undefined }
}

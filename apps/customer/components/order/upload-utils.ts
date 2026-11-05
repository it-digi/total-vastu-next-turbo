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

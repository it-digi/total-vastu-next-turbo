import type { UploadedFile } from "./order-context"

export const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"]
export const MAX_BYTES = 10 * 1024 * 1024

export function toUploadedFile(file: File): { file?: UploadedFile; error?: string } {
  if (!ACCEPTED_TYPES.includes(file.type)) return { error: "Please upload a PDF, JPG or PNG file." }
  if (file.size > MAX_BYTES) return { error: "File is larger than 10 MB." }
  return { file: { name: file.name, size: file.size, url: URL.createObjectURL(file) } }
}

export function isImage(name: string) {
  return /\.(png|jpe?g)$/i.test(name)
}

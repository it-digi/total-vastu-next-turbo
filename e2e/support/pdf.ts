import { PDFDocument } from "pdf-lib"
import { admin } from "./supabase"

/** The stored report PDF: proves the file really is a PDF and how many pages it has. */
export async function storedPdf(path: string) {
  const { data, error } = await admin.storage.from("reports").download(path)
  if (error) throw new Error(`download ${path}: ${error.message}`)
  return pdfInfo(Buffer.from(await data.arrayBuffer()))
}

export async function pdfInfo(bytes: Buffer) {
  return { magic: bytes.subarray(0, 5).toString(), size: bytes.length, pages: (await PDFDocument.load(bytes)).getPageCount() }
}

import fs from "node:fs"
import path from "node:path"
import zlib from "node:zlib"

export const HOUSE_PLAN_PDF = path.resolve(__dirname, "../fixtures/data/house-plan.pdf")
export const housePlanPdf = () => fs.readFileSync(HOUSE_PLAN_PDF)

/** A 1x1 PNG: stands in for a compass photo (the AI mock reads the file name, not the pixels). */
export const TINY_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64")

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (b: Buffer) => {
  let c = 0xffffffff
  for (const x of b) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc(body))
  return Buffer.concat([len, body, sum])
}

/** A drawn floor plan (room outlines on white) so the generator's image-plan path has something real to load. */
export function planPng(w: number, h: number): Buffer {
  const stride = w * 4 + 1
  const px = Buffer.alloc(h * stride, 255)
  for (let y = 0; y < h; y++) px[y * stride] = 0 // PNG filter byte
  const fill = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * stride + 1 + x * 4
        px[i] = px[i + 1] = px[i + 2] = 30
      }
  }
  const box = (x0: number, y0: number, x1: number, y1: number) => {
    fill(x0, y0, x1, y0 + 2); fill(x0, y1 - 2, x1, y1); fill(x0, y0, x0 + 2, y1); fill(x1 - 2, y0, x1, y1)
  }
  box(40, 30, w - 40, h - 30); box(40, 30, w / 2, h / 2); box(w / 2, 30, w - 40, h / 2); box(40, h / 2, w - 40, h - 30)
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(px)), chunk("IEND", Buffer.alloc(0))])
}

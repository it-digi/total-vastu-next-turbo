import { detectCompassHeading, MAX_BYTES, validateFile } from "../order/upload-utils"

const file = (size: number, type = "image/png", name = "c.png") => {
  const f = new File(["x"], name, { type })
  Object.defineProperty(f, "size", { value: size })
  return f
}

it.each([
  [file(10, "text/plain", "a.txt"), "Please upload a PDF, JPG or PNG file."],
  [file(MAX_BYTES + 1), "File is larger than 10 MB."],
  [file(0), "That file is empty."],
  [file(10), null],
])("validateFile explains what is wrong", (input, error) => {
  expect(validateFile(input)).toBe(error)
})

describe("detectCompassHeading", () => {
  const reply = (response: () => Promise<unknown>) => (global.fetch = jest.fn(response) as never)

  it.each([
    [file(10, "application/pdf", "a.pdf"), "Please upload a JPG or PNG image of your compass."],
    [file(MAX_BYTES + 1), "Image size exceeds 10 MB limit."],
  ])("refuses an unusable image without calling the service", async (input, error) => {
    reply(async () => ({}))
    expect(await detectCompassHeading(input)).toEqual({ error })
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    ["the network fails", () => Promise.reject(new Error("offline")), /unreachable/],
    ["the image is rejected", async () => ({ ok: false, status: 422 }), /clearly visible/],
    ["the service errors", async () => ({ ok: false, status: 500 }), /encountered an error/],
    ["the reply is not JSON", async () => ({ ok: true, json: () => Promise.reject(new Error("bad")) }), /Invalid response/],
  ])("explains when %s", async (_, response, error) => {
    reply(response)
    expect((await detectCompassHeading(file(10))).error).toMatch(error)
  })

  it("returns the heading", async () => {
    reply(async () => ({ ok: true, json: async () => ({ heading_deg: 90, cardinal: " e " }) }))
    expect(await detectCompassHeading(file(10))).toEqual({ deg: 90, cardinal: "E" })
  })
})

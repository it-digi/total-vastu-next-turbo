/** @jest-environment node */
jest.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "10.1.1.1" }) }))
jest.mock("../../lib/logger", () => ({ log: { error: jest.fn(), warn: jest.fn(), info: jest.fn() } }))
jest.mock("server-only", () => ({}))
// The database: rate-limit counts and the insert.
const inserted: Record<string, unknown>[] = []
let insertError: unknown = null
const query = () => {
  const q = { select: () => q, eq: () => q, gte: () => Promise.resolve({ count: 0, error: null }) }
  return q
}
// Storage: signed upload slots and download links in the order-files bucket.
const storage = {
  createSignedUploadUrl: jest.fn(async (path: string) => ({ data: { path, token: "tok", signedUrl: "u" }, error: null as unknown })),
  createSignedUrl: jest.fn(async (path: string) => ({ data: { signedUrl: `https://files.example/${path}?token=x` }, error: null as unknown })),
}
const bucket = jest.fn(() => storage)
jest.mock("../../lib/supabase/admin", () => ({
  createAdminClient: () => ({
    storage: { from: bucket },
    from: () => ({
      ...query(),
      insert: (row: Record<string, unknown>) => {
        inserted.push(row)
        return { select: () => ({ single: async () => (insertError ? { data: null, error: insertError } : { data: { id: "app-1" }, error: null }) }) }
      },
    }),
  }),
}))
import { randomBytes } from "node:crypto"
import { fileLink, startFileUpload, submitApplication } from "../consultant_form/actions"
import { verhoeffValid } from "../../components/consultant-form/rules"

const first11 = "23456789012"
const AADHAAR = first11 + [...Array(10).keys()].find((d) => verhoeffValid(first11 + d))
const valid = {
  name: "Ananya Rao",
  phone: "9876543211",
  age: "35",
  qualification: "B.Arch",
  experienceYears: "8",
  experienceDetails: "Homes and offices",
  pan: "ABCPE1234F",
  aadhaar: AADHAAR,
  accountHolder: "Ananya Rao",
  bankName: "State Bank of India",
  accountNumber: "112233445566",
  accountNumberConfirm: "112233445566",
  ifsc: "SBIN0001234",
  consent: "yes",
  website: "",
  photoPath: "consultant-applications/7c9e6679-7425-40de-944b-e07fc1f90ae7/photo.jpg",
  panCardPath: "consultant-applications/9b2e1a1c-6d3f-4a8e-9c1d-2f4b6a8c0e1f/panCard.pdf",
  aadhaarCardPath: "consultant-applications/3d6f8a0c-2e4b-4c6d-8e0f-1a3c5e7a9b2d/aadhaarCard.jpg",
}

beforeEach(() => {
  inserted.length = 0
  insertError = null
  delete process.env.CONSULTANT_FORM_KEY
  process.env.CONSULTANT_DATA_KEY = randomBytes(32).toString("base64")
})

it("saves the application with PAN, Aadhaar and account number encrypted", async () => {
  expect(await submitApplication(valid)).toEqual({ ok: true })
  const row = inserted[0]!
  for (const secret of ["ABCPE1234F", AADHAAR, "112233445566"]) expect(JSON.stringify(row)).not.toContain(secret)
  expect(row).toMatchObject({ full_name: "Ananya Rao", pan_last4: "234F", aadhaar_last4: AADHAAR.slice(-4), account_last4: "5566", ifsc: "SBIN0001234" })
})

it("rejects invalid details without saving", async () => {
  expect((await submitApplication({ ...valid, accountNumberConfirm: "1" })).ok).toBe(false)
  expect(inserted).toHaveLength(0)
})

it("reports a failed save", async () => {
  insertError = { message: "boom" }
  expect((await submitApplication(valid)).ok).toBe(false)
})

it("refuses when the encryption key is missing", async () => {
  delete process.env.CONSULTANT_DATA_KEY
  expect((await submitApplication(valid)).ok).toBe(false)
  expect(inserted).toHaveLength(0)
})

it.each([
  ["panCardPath", "Please upload your PAN card.", "panCard"],
  ["aadhaarCardPath", "Please upload your Aadhaar card.", "aadhaarCard"],
])("requires %s", async (key, error, field) => {
  for (const path of ["", "user-1/order-2/plan.pdf", valid.photoPath]) expect(await submitApplication({ ...valid, [key]: path })).toEqual({ ok: false, error, field })
  expect(inserted).toHaveLength(0)
})

it("requires a photo", async () => {
  for (const photoPath of ["", "user-1/order-2/plan.jpg", "consultant-applications/7c9e6679-7425-40de-944b-e07fc1f90ae7/resume.pdf"])
    expect(await submitApplication({ ...valid, photoPath })).toEqual({ ok: false, error: "Please upload your photo.", field: "photo" })
  expect(inserted).toHaveLength(0)
})

describe("photo and profile / resume upload", () => {
  const ID = "0f8fad5b-d9cb-469f-a165-70867728950e"

  it.each([
    ["panCard", "application/pdf", /^consultant-applications\/[0-9a-f-]{36}\/panCard\.pdf$/],
    ["aadhaarCard", "image/png", /^consultant-applications\/[0-9a-f-]{36}\/aadhaarCard\.png$/],
    ["photo", "image/jpeg", /^consultant-applications\/[0-9a-f-]{36}\/photo\.jpg$/],
    ["resume", "application/pdf", /^consultant-applications\/[0-9a-f-]{36}\/resume\.pdf$/],
  ])("hands out a one-time %s upload slot in the private order-files bucket", async (kind, type, path) => {
    const slot = await startFileUpload({ kind, type, size: 200_000 })
    expect(slot).toMatchObject({ ok: true, token: "tok" })
    expect(bucket).toHaveBeenCalledWith("order-files")
    expect(slot.ok && slot.path).toMatch(path)
  })

  it.each([
    ["a PDF as the photo", { kind: "photo", type: "application/pdf", size: 1000 }, "Please choose a photo"],
    ["a Word file as the PAN card", { kind: "panCard", type: "application/msword", size: 1000 }, "PAN card"],
    ["a Word resume", { kind: "resume", type: "application/msword", size: 1000 }, "PDF or a photo"],
    ["an empty file", { kind: "resume", type: "application/pdf", size: 0 }, "empty"],
    ["a file over 10 MB", { kind: "photo", type: "image/png", size: 11 * 1024 * 1024 }, "10 MB"],
    ["an unknown kind", { kind: "passport", type: "image/png", size: 1000 }, "could not upload"],
  ])("refuses %s", async (_, file, message) => {
    const slot = await startFileUpload(file)
    expect(slot.ok).toBe(false)
    expect(!slot.ok && slot.error).toContain(message)
  })

  it("links only to that kind of file under consultant-applications/; the resume downloads, the photo opens", async () => {
    expect(await fileLink({ kind: "resume", path: `consultant-applications/${ID}/resume.pdf` })).toEqual({ ok: true, url: expect.stringContaining("resume.pdf") })
    expect(storage.createSignedUrl).toHaveBeenLastCalledWith(expect.any(String), 30 * 24 * 3600, { download: true })
    expect((await fileLink({ kind: "photo", path: `consultant-applications/${ID}/photo.png` })).ok).toBe(true)
    expect(storage.createSignedUrl).toHaveBeenLastCalledWith(expect.any(String), 30 * 24 * 3600, undefined)
    for (const [kind, path] of [
      ["resume", "user-1/order-2/plan.pdf"],
      ["resume", "consultant-applications/../user-1/plan.pdf"],
      ["photo", `consultant-applications/${ID}/resume.pdf`],
      ["resume", ""],
    ])
      expect((await fileLink({ kind, path })).ok).toBe(false)
  })

  it("needs the form key when one is set", async () => {
    process.env.CONSULTANT_FORM_KEY = "secret"
    expect((await startFileUpload({ kind: "photo", type: "image/png", size: 10, key: "wrong" })).ok).toBe(false)
    expect((await startFileUpload({ kind: "photo", type: "image/png", size: 10, key: "secret" })).ok).toBe(true)
  })

  it("stores the photo and resume paths with the application, and ignores a resume path that is not one", async () => {
    const resumePath = `consultant-applications/${ID}/resume.pdf`
    await submitApplication({ ...valid, resumePath })
    await submitApplication({ ...valid, resumePath: "user-1/order-2/plan.pdf" })
    expect(inserted.map((r) => [r.photo_path, r.resume_path, r.pan_card_path, r.aadhaar_card_path])).toEqual([
      [valid.photoPath, resumePath, valid.panCardPath, valid.aadhaarCardPath],
      [valid.photoPath, null, valid.panCardPath, valid.aadhaarCardPath],
    ])
  })
})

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
import { resumeLink, startResumeUpload, submitApplication } from "../consultant_form/actions"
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

describe("profile / resume upload", () => {
  const PATH = /^consultant-applications\/[0-9a-f-]{36}\/resume\.pdf$/

  it("hands out a one-time upload slot in the private order-files bucket", async () => {
    const slot = await startResumeUpload({ type: "application/pdf", size: 200_000 })
    expect(slot).toMatchObject({ ok: true, token: "tok" })
    expect(bucket).toHaveBeenCalledWith("order-files")
    expect(slot.ok && slot.path).toMatch(PATH)
  })

  it.each([
    ["a Word file", { type: "application/msword", size: 1000 }, "PDF or a photo"],
    ["an empty file", { type: "application/pdf", size: 0 }, "empty"],
    ["a file over 10 MB", { type: "image/png", size: 11 * 1024 * 1024 }, "10 MB"],
  ])("refuses %s", async (_, file, message) => {
    const slot = await startResumeUpload(file)
    expect(slot.ok).toBe(false)
    expect(!slot.ok && slot.error).toContain(message)
  })

  it("links only to files under consultant-applications/", async () => {
    const ok = await resumeLink({ path: "consultant-applications/0f8fad5b-d9cb-469f-a165-70867728950e/resume.pdf" })
    expect(ok).toEqual({ ok: true, url: expect.stringContaining("resume.pdf") })
    expect(storage.createSignedUrl).toHaveBeenLastCalledWith(expect.any(String), 30 * 24 * 3600, { download: true })
    for (const path of ["user-1/order-2/plan.pdf", "consultant-applications/../user-1/plan.pdf", ""]) expect((await resumeLink({ path })).ok).toBe(false)
  })

  it("needs the form key when one is set", async () => {
    process.env.CONSULTANT_FORM_KEY = "secret"
    expect((await startResumeUpload({ type: "application/pdf", size: 10, key: "wrong" })).ok).toBe(false)
    expect((await startResumeUpload({ type: "application/pdf", size: 10, key: "secret" })).ok).toBe(true)
  })

  it("stores the resume path with the application, and ignores any other path", async () => {
    const resumePath = "consultant-applications/0f8fad5b-d9cb-469f-a165-70867728950e/resume.pdf"
    await submitApplication({ ...valid, resumePath })
    await submitApplication({ ...valid, resumePath: "user-1/order-2/plan.pdf" })
    expect(inserted.map((r) => r.resume_path)).toEqual([resumePath, null])
  })
})

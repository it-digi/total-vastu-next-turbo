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
jest.mock("../../lib/supabase/admin", () => ({
  createAdminClient: () => ({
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
import { submitApplication } from "../consultant_form/actions"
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

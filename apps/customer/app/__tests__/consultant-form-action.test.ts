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
// The real render() uses a dynamic import that Jest cannot run; React's renderer produces the same markup.
jest.mock("react-email", () => ({
  ...jest.requireActual("react-email"),
  render: async (el: import("react").ReactElement) => jest.requireActual("react-dom/server").renderToStaticMarkup(el),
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
const fetchMock = jest.fn()

beforeEach(() => {
  inserted.length = 0
  insertError = null
  delete process.env.CONSULTANT_FORM_KEY
  process.env.CONSULTANT_DATA_KEY = randomBytes(32).toString("base64")
  process.env.RESEND_API_KEY = "re_test"
  fetchMock.mockReset().mockResolvedValue(new Response("{}"))
  global.fetch = fetchMock
})

it("saves the application encrypted and emails the contact inbox with the numbers masked", async () => {
  expect(await submitApplication(valid)).toEqual({ ok: true })

  const row = inserted[0]!
  expect(JSON.stringify(row)).not.toContain("ABCPE1234F")
  expect(JSON.stringify(row)).not.toContain(AADHAAR)
  expect(JSON.stringify(row)).not.toContain("112233445566")

  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe("https://api.resend.com/emails")
  const body = JSON.parse(init.body)
  expect(body).toMatchObject({ to: "contact@totalvastu.com", subject: "New consultant application from Ananya Rao | Total Vastu" })
  for (const part of ["Ananya Rao", "+91 9876543211", "B.Arch", "8 years", "Homes and offices", "State Bank of India", "SBIN0001234", "••••••234F", AADHAAR.slice(-4), "5566"]) {
    expect(body.html).toContain(part)
    expect(body.text).toContain(part)
  }
  for (const secret of ["ABCPE1234F", AADHAAR, "112233445566"]) {
    expect(body.html).not.toContain(secret)
    expect(body.text).not.toContain(secret)
  }
})

it("sends to CONTACT_TO_EMAIL when it is set, like the landing form", async () => {
  process.env.CONTACT_TO_EMAIL = "team@example.org"
  await submitApplication(valid)
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).to).toBe("team@example.org")
  delete process.env.CONTACT_TO_EMAIL
})

it("still succeeds when the email fails, because the application is saved", async () => {
  fetchMock.mockResolvedValue(new Response("down", { status: 500 }))
  expect(await submitApplication(valid)).toEqual({ ok: true })
  expect(inserted).toHaveLength(1)
})

it("sends no email when the details are invalid or cannot be saved", async () => {
  expect((await submitApplication({ ...valid, accountNumberConfirm: "1" })).ok).toBe(false)
  insertError = { message: "boom" }
  expect((await submitApplication(valid)).ok).toBe(false)
  expect(fetchMock).not.toHaveBeenCalled()
})

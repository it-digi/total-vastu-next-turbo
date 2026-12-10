import { expect, test } from "../../fixtures"
import { AdminStaffPage } from "../../pages/admin-staff.page"
import { URLS } from "../../support/env"
import { uniquePhone } from "../../support/factories"
import { rolesOf } from "../../support/generator-edge"

test.describe("admin staff: granting a role", () => {
  const BAD_NUMBERS = [
    ["too short", "12345"],
    ["nine digits", "999912345"],
    ["starts with 5", "5123456789"],
    ["letters", "abcdefghij"],
    ["a landline-style number", "0112345678"],
  ] as const
  for (const [label, number] of BAD_NUMBERS) {
    test(`a number that is ${label} is refused with the format message`, async ({ factory, openAs }) => {
      const staff = new AdminStaffPage(await openAs(await factory.createAdmin()))
      await staff.open()
      await staff.grantRole(number)
      await expect(staff.status).toHaveText("Enter a valid 10-digit mobile number.")
    })
  }

  test("a number nobody has signed in with is refused and says what to do", async ({ factory, openAs }) => {
    const staff = new AdminStaffPage(await openAs(await factory.createAdmin()))
    await staff.open()
    await staff.grantRole(uniquePhone())
    await expect(staff.status).toContainText("No account for that number yet")
  })

  const FORMATS: [string, (phone: string) => string][] = [
    ["with +91 and spaces", (p) => `+91 ${p.slice(0, 5)} ${p.slice(5)}`],
    ["with a leading 91", (p) => `91${p}`],
    ["with a leading 0", (p) => `0${p}`],
    ["with dashes", (p) => `${p.slice(0, 3)}-${p.slice(3, 6)}-${p.slice(6)}`],
    ["padded with spaces", (p) => `  ${p}  `],
  ]
  for (const [label, format] of FORMATS) {
    test(`a number written ${label} finds the same person`, async ({ factory, openAs }) => {
      const newcomer = await factory.createUser()
      const staff = new AdminStaffPage(await openAs(await factory.createAdmin()))
      await staff.open()
      await staff.grantRole(format(newcomer.phone))
      await expect(staff.status).toHaveText("Role granted.")
      expect(await rolesOf(newcomer.id)).toEqual(["customer", "report_generator"])
    })
  }

  test("granting the same role twice is harmless and leaves one row", async ({ factory, openAs }) => {
    const newcomer = await factory.createUser()
    const staff = new AdminStaffPage(await openAs(await factory.createAdmin()))
    await staff.open()
    await staff.grantRole(newcomer.phone)
    await expect(staff.status).toHaveText("Role granted.")
    await staff.grantRole(newcomer.phone)
    await expect(staff.status).toHaveText("Role granted.")
    expect(await rolesOf(newcomer.id)).toEqual(["customer", "report_generator"])
  })

  test("a role granted here works at once in the generator app", async ({ factory, openAs, anonymous }) => {
    const newcomer = await factory.createUser()
    const staff = new AdminStaffPage(await openAs(await factory.createAdmin()))
    await staff.open()
    await staff.grantRole(newcomer.phone)
    await expect(staff.status).toHaveText("Role granted.")
    const theirs = await openAs(newcomer)
    await theirs.goto(URLS.generator)
    await expect(theirs.getByRole("heading", { name: "Tasks" })).toBeVisible()
    void anonymous
  })

  test("a new consultant needs a name and a fee, and nothing is granted without them", async ({ factory, openAs, db }) => {
    const newcomer = await factory.createUser()
    const staff = new AdminStaffPage(await openAs(await factory.createAdmin()))
    await staff.open()
    await staff.grantRole(newcomer.phone, "consultant")
    await expect(staff.status).toHaveText("A new consultant needs a name and a fee (₹).")
    expect(await rolesOf(newcomer.id)).toEqual(["customer"])
    expect((await db.from("consultants").select("id").eq("profile_id", newcomer.id)).data).toEqual([])
  })

  test("a consultant with a name and fee gets a profile row with the fee in paise", async ({ factory, openAs, db }) => {
    const newcomer = await factory.createUser()
    const staff = new AdminStaffPage(await openAs(await factory.createAdmin()))
    await staff.open()
    try {
      await staff.grantRole(newcomer.phone, "consultant", { name: "Dr. Edge Case", fee: "1250" })
      await expect(staff.status).toHaveText("Role granted.")
      const { data } = await db.from("consultants").select("name, fee_paise, slug").eq("profile_id", newcomer.id).single()
      expect(data).toMatchObject({ name: "Dr. Edge Case", fee_paise: 125000 })
      expect(await rolesOf(newcomer.id)).toContain("consultant")
    } finally {
      await db.from("consultants").delete().eq("profile_id", newcomer.id) // do not leave a listed consultant behind
    }
  })
})

test.describe("admin staff: revoking", () => {
  test("revoking a generator keeps their other roles and ends their access to the generator app", async ({ factory, openAs, db }) => {
    const person = await factory.createUser({ roles: ["report_generator", "consultant"] })
    const page = await openAs(await factory.createAdmin())
    await page.goto(`${URLS.admin}/staff`)
    const row = page.locator("li", { hasText: person.phone }).first()
    await row.getByRole("button", { name: "Revoke" }).click()
    await expect(page.locator("li", { hasText: person.phone }).getByText("Revoke")).toHaveCount(1) // the consultant row is still listed
    expect(await rolesOf(person.id)).toEqual(["consultant", "customer"])

    const theirs = await openAs(person)
    await theirs.goto(URLS.generator)
    await expect(theirs).toHaveURL(/no-access/)
    void db
  })

  test("revoking from the Consultants column removes only the consultant role", async ({ factory, openAs }) => {
    const person = await factory.createUser({ roles: ["report_generator", "consultant"] })
    const page = await openAs(await factory.createAdmin())
    await page.goto(`${URLS.admin}/staff`)
    const consultants = page.locator("section", { has: page.getByRole("heading", { name: "Consultants" }) })
    await consultants.locator("li", { hasText: person.phone }).getByRole("button", { name: "Revoke" }).click()
    await expect(consultants.locator("li", { hasText: person.phone })).toHaveCount(0)
    expect(await rolesOf(person.id)).toEqual(["customer", "report_generator"])
  })

  test("the staff lists show people by name and number, never by raw id", async ({ factory, openAs }) => {
    const person = await factory.createGenerator()
    const page = await openAs(await factory.createAdmin())
    await page.goto(`${URLS.admin}/staff`)
    const row = page.locator("li", { hasText: person.phone })
    await expect(row).toContainText(person.name)
    await expect(row).not.toContainText(person.id)
  })
})

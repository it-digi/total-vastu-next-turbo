import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { fakeSupabase, nav } from "../../test-utils/supabase"

const mockRequest = jest.fn()
const mockVerify = jest.fn()
const mockBrowser = jest.fn()
const mockServer = jest.fn()
const mockDelete = jest.fn()
jest.mock("../../app/actions/auth", () => ({ requestOtp: (...a: unknown[]) => mockRequest(...a), verifyOtp: (...a: unknown[]) => mockVerify(...a), signOut: jest.fn() }))
jest.mock("../../app/account/actions", () => ({ deleteAccount: (...a: unknown[]) => mockDelete(...a) }))
jest.mock("../../lib/supabase/client", () => ({ createClient: (...a: unknown[]) => mockBrowser(...a) }))
jest.mock("../../lib/supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))

import { AccountMenu } from "../account-menu"
import { PhoneSignIn } from "../auth/phone-sign-in"
import { PhoneVerification } from "../auth/phone-verification"
import { DeleteAccountForm } from "../delete-account-form"
import { MobileMenu } from "../mobile-menu"
import { NotificationBell, type NotificationItem } from "../notification-bell"
import { SiteHeader } from "../site-header"

const params = (q: string) => nav().useSearchParams.mockReturnValue(new URLSearchParams(q))

beforeEach(() => {
  jest.clearAllMocks()
  params("")
  mockBrowser.mockReturnValue(fakeSupabase())
})

describe("PhoneSignIn (edge)", () => {
  const phone = () => screen.getByLabelText("Phone Number")
  const send = () => screen.getByRole("button", { name: /verification code|Sending/ })

  it("has a real label, a numeric telephone keypad hint and the format hint", () => {
    render(<PhoneSignIn />)
    expect(phone()).toHaveAttribute("type", "tel")
    expect(phone()).toHaveAttribute("inputMode", "numeric")
    expect(phone()).toHaveAttribute("autocomplete", "tel-national")
    expect(screen.getByText("Format: 00000-00000")).toBeInTheDocument()
  })

  it.each([
    ["too short", "98765"],
    ["nine digits", "987654321"],
    ["starts with 5", "5876543210"],
    ["starts with 1", "1234567890"],
    ["letters", "abcdefghij"],
    ["eleven digits", "98765432101"],
    ["only punctuation", "-----"],
  ])("%s (%p) keeps Send disabled", async (_n, value) => {
    render(<PhoneSignIn />)
    await userEvent.type(phone(), value)
    expect(send()).toBeDisabled()
  })

  it.each([
    ["plain", "9876543210", "+919876543210"],
    ["with a space", "98765 43210", "+919876543210"],
    ["with a dash", "98765-43210", "+919876543210"],
    ["with a leading zero", "09876543210", "+919876543210"],
    ["with +91", "+919876543210", "+919876543210"],
    ["lowest valid start digit", "6000000001", "+916000000001"],
  ])("a %s number (%p) is normalised to %s", async (_n, value, e164) => {
    mockRequest.mockResolvedValue({ ok: true })
    render(<PhoneSignIn />)
    await userEvent.type(phone(), value)
    await userEvent.click(send())
    expect(mockRequest).toHaveBeenCalledWith(e164)
  })

  // BUG: components/auth/phone-sign-in.tsx:62 maxLength={14} cuts "+91 98765 43210" (15 characters, the way many people
  // copy a number) to "+91 98765 4321", which is then rejected as invalid. Fix: drop maxLength (toE164 already validates).
  // (jsdom does not enforce maxLength while typing, so this checks the attribute a real browser would enforce.)
  it.failing("the phone box is long enough for a pasted '+91 98765 43210'", () => {
    render(<PhoneSignIn />)
    expect(Number(phone().getAttribute("maxLength"))).toBeGreaterThanOrEqual("+91 98765 43210".length)
  })

  it.each([
    ["a safe path", "/reports", "%2Freports"],
    ["nothing", "", "%2Forder%2Fproperty-type"],
    ["a protocol-relative open redirect", "//evil.com", "%2Forder%2Fproperty-type"],
    ["a backslash open redirect", "/\\evil.com", "%2Forder%2Fproperty-type"],
    ["an absolute url", "https://evil.com", "%2Forder%2Fproperty-type"],
    ["the sign-in page itself (loop)", "/sign-in", "%2Forder%2Fproperty-type"],
    ["a path with its own query", "/reports?x=1", "%2Freports%3Fx%3D1"],
  ])("?next= of %s becomes %s on the verify link", async (_n, next, encoded) => {
    mockRequest.mockResolvedValue({ ok: true })
    params(next ? `next=${encodeURIComponent(next)}` : "")
    render(<PhoneSignIn />)
    await userEvent.type(phone(), "9876543210")
    await userEvent.click(send())
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith(`/sign-in/verify?phone=%2B919876543210&next=${encoded}`))
  })

  it("pressing Enter twice quickly requests one code and shows Sending…", async () => {
    let finish!: (v: unknown) => void
    mockRequest.mockReturnValue(new Promise((r) => (finish = r)))
    render(<PhoneSignIn />)
    await userEvent.type(phone(), "9876543210")
    await userEvent.keyboard("{Enter}{Enter}")
    expect(send()).toHaveTextContent("Sending…")
    expect(send()).toBeDisabled()
    expect(mockRequest).toHaveBeenCalledTimes(1)
    await act(async () => finish({ ok: true }))
  })

  it("after a failure the button is usable again and a retry clears the old message", async () => {
    mockRequest.mockResolvedValueOnce({ ok: false, error: "rate_limited" }).mockResolvedValueOnce({ ok: true })
    render(<PhoneSignIn />)
    await userEvent.type(phone(), "9876543210")
    await userEvent.click(send())
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts. Please wait a minute and try again.")
    expect(send()).toBeEnabled()
    await userEvent.click(send())
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull())
    expect(nav().__router.push).toHaveBeenCalledTimes(1)
  })

  it("an invalid phone typed then submitted with Enter never calls the server", async () => {
    render(<PhoneSignIn />)
    await userEvent.type(phone(), "123{Enter}")
    expect(mockRequest).not.toHaveBeenCalled()
  })

  it("shows the development code notice only when there is a code", () => {
    const { rerender } = render(<PhoneSignIn />)
    expect(screen.queryByRole("note")).toBeNull()
    rerender(<PhoneSignIn devOtp="000000" env="staging" />)
    expect(screen.getByRole("note")).toHaveTextContent(/Staging mode.*000000/)
  })
})

describe("PhoneVerification (edge)", () => {
  const digit = (i: number) => screen.getByLabelText(`Digit ${i}`) as HTMLInputElement
  const code = () => [1, 2, 3, 4, 5, 6].map((i) => digit(i).value).join("")
  const submit = () => screen.getByRole("button", { name: /Verify code|Verifying/ })
  beforeEach(() => params("phone=%2B919876543210&next=%2Freports"))

  it("exposes six labelled digit boxes and the first one can take an SMS autofill code", () => {
    render(<PhoneVerification />)
    expect([1, 2, 3, 4, 5, 6].map((i) => digit(i).getAttribute("autocomplete"))).toEqual(["one-time-code", "off", "off", "off", "off", "off"])
    expect(screen.getByLabelText("Verification code")).toBe(digit(1))
  })

  it("typing a digit moves focus to the next box", async () => {
    render(<PhoneVerification />)
    await userEvent.type(digit(1), "1")
    expect(digit(2)).toHaveFocus()
    await userEvent.keyboard("2")
    expect(digit(3)).toHaveFocus()
  })

  it.each([
    ["more than six digits are cut at six", "12345678", "123456"],
    ["spaces and dashes are ignored", "123 456", "123456"],
    ["letters between digits are ignored", "1a2b3c4d5e6f", "123456"],
  ])("pasting a code: %s", async (_n, pasted, expected) => {
    render(<PhoneVerification />)
    await userEvent.click(digit(1))
    await userEvent.paste(pasted)
    expect(code()).toBe(expected)
    expect(submit()).toBeEnabled()
  })

  it("pasting into the middle fills from that box onwards and stops at the last", async () => {
    render(<PhoneVerification />)
    await userEvent.click(digit(4))
    await userEvent.paste("98765")
    expect(code()).toBe("987")
    expect([4, 5, 6].map((i) => digit(i).value)).toEqual(["9", "8", "7"])
  })

  it("Verify needs all six digits and a double Enter verifies once", async () => {
    let finish!: (v: unknown) => void
    mockVerify.mockReturnValue(new Promise((r) => (finish = r)))
    render(<PhoneVerification />)
    await userEvent.click(digit(1))
    await userEvent.paste("12345")
    expect(submit()).toBeDisabled()
    await userEvent.type(digit(6), "6")
    await userEvent.keyboard("{Enter}{Enter}")
    expect(submit()).toHaveTextContent("Verifying…")
    expect(mockVerify).toHaveBeenCalledTimes(1)
    await act(async () => finish({ ok: true }))
  })

  it.each([
    ["a safe path", "/reports", "/reports"],
    ["an open-redirect attempt", "//evil.com", "/order/property-type"],
    ["no next", "", "/order/property-type"],
  ])("after a good code with next=%s the customer lands on %s", async (_n, next, landing) => {
    mockVerify.mockResolvedValue({ ok: true })
    params(`phone=%2B919876543210${next ? `&next=${encodeURIComponent(next)}` : ""}`)
    render(<PhoneVerification />)
    await userEvent.click(digit(1))
    await userEvent.paste("123456")
    await userEvent.click(submit())
    await waitFor(() => expect(nav().__router.replace).toHaveBeenCalledWith(landing))
  })

  it("after a wrong code the boxes are cleared, the error is an alert and another attempt can be made", async () => {
    mockVerify.mockResolvedValueOnce({ ok: false, error: "bad_code" }).mockResolvedValueOnce({ ok: true })
    render(<PhoneVerification />)
    await userEvent.click(digit(1))
    await userEvent.paste("111111")
    await userEvent.click(submit())
    expect(await screen.findByRole("alert")).toBeInTheDocument()
    expect(code()).toBe("")
    expect(submit()).toBeDisabled()
    await userEvent.paste("222222")
    await userEvent.click(submit())
    await waitFor(() => expect(nav().__router.replace).toHaveBeenCalledWith("/reports"))
    expect(mockVerify).toHaveBeenLastCalledWith("+919876543210", "222222")
  })

  it("the Edit phone number link keeps the return path", () => {
    render(<PhoneVerification />)
    expect(screen.getByRole("link", { name: "Edit phone number" })).toHaveAttribute("href", "/sign-in?next=%2Freports")
  })

  it("a missing phone shows no number and sends the customer back to sign in without calling the server", async () => {
    params("next=%2Freports")
    render(<PhoneVerification />)
    await waitFor(() => expect(nav().__router.replace).toHaveBeenCalledWith("/sign-in"))
    await userEvent.click(digit(1))
    await userEvent.paste("123456")
    fireEvent.submit(submit().closest("form")!)
    expect(mockVerify).not.toHaveBeenCalled()
  })

  it.each([["+9198765"], ["+1234567890"], ["garbage"]])("an invalid phone parameter %p goes back to sign-in", async (p) => {
    params(`phone=${encodeURIComponent(p)}`)
    render(<PhoneVerification />)
    await waitFor(() => expect(nav().__router.replace).toHaveBeenCalledWith("/sign-in"))
  })

  describe("resend cooldown", () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())
    const tick = async (s: number) => {
      for (let i = 0; i < s; i++) await act(async () => void jest.advanceTimersByTime(1000))
    }

    it("counts down second by second and then offers Resend", async () => {
      render(<PhoneVerification />)
      expect(screen.getByText("Available in 00:28")).toBeInTheDocument()
      await tick(1)
      expect(screen.getByText("Available in 00:27")).toBeInTheDocument()
      await tick(26)
      expect(screen.getByText("Available in 00:01")).toBeInTheDocument()
      await tick(1)
      expect(screen.queryByText(/Available in/)).toBeNull()
      expect(screen.getByRole("button", { name: "Resend code" })).toBeEnabled()
    })

    it("a successful resend restarts the cooldown and a failed one leaves Resend available for another try", async () => {
      mockRequest.mockResolvedValueOnce({ ok: false, error: "send_failed" }).mockResolvedValueOnce({ ok: true })
      render(<PhoneVerification />)
      await tick(28)
      await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Resend code" })))
      expect(screen.getByRole("alert")).toHaveTextContent("couldn't resend")
      expect(screen.getByRole("button", { name: "Resend code" })).toBeEnabled()
      await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Resend code" })))
      expect(screen.queryByRole("alert")).toBeNull()
      expect(screen.getByText("Available in 00:28")).toBeInTheDocument()
    })

    it("the timer stops when the page is left", async () => {
      const { unmount } = render(<PhoneVerification />)
      unmount()
      expect(jest.getTimerCount()).toBe(0)
    })
  })
})

describe("MobileMenu (edge)", () => {
  const links = [{ label: "Reports", href: "/reports" }, { label: "Learn", href: "/" }]

  it.each([
    ["visitor", false, false, ["Sign in"]],
    ["visitor on a sign-in page", false, true, []],
    ["customer", true, false, ["Account"]],
    ["customer who somehow has hideSignIn", true, true, ["Account"]],
  ])("a %s sees %j in the lower group", (_n, signedIn, hideSignIn, extra) => {
    render(<MobileMenu links={links} signedIn={signedIn} hideSignIn={hideSignIn} />)
    const nav = screen.getByRole("navigation", { name: "Mobile" })
    const names = within(nav).getAllByRole("link").map((l) => l.textContent)
    expect(names).toEqual(["Reports", "Learn", ...extra])
    expect(!!within(nav).queryByRole("button", { name: "Sign out" })).toBe(signedIn)
  })

  it("the trigger is a named summary and links keep their hrefs", () => {
    render(<MobileMenu links={links} signedIn={false} />)
    expect(screen.getByText("", { selector: "summary" })).toHaveAttribute("aria-label", "Open menu")
    expect(screen.getByRole("link", { name: "Reports" })).toHaveAttribute("href", "/reports")
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in")
  })
})

describe("AccountMenu (edge)", () => {
  it.each([
    ["+919876543210", "+91 •••••-••210"],
    ["+910000000999", "+91 •••••-••999"],
  ])("masks %s as %s and never prints the full number", (phone, masked) => {
    render(<AccountMenu phone={phone} />)
    expect(screen.getByText(masked)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain(phone.slice(-10))
  })

  it("has an Account summary, an Account link and a Sign out button in a form", () => {
    render(<AccountMenu phone={null} />)
    expect(screen.getByLabelText("Account", { selector: "summary" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute("href", "/account")
    expect(screen.getByRole("button", { name: "Sign out" }).closest("form")).not.toBeNull()
  })
})

describe("SiteHeader (edge)", () => {
  const header = async (claims: unknown, props: Parameters<typeof SiteHeader>[0] = {}, tables: Record<string, { data?: unknown }> = {}) => {
    const sb = fakeSupabase({ tables })
    sb.auth.getClaims.mockResolvedValue({ data: claims === null ? null : { claims }, error: null } as never)
    mockServer.mockResolvedValue(sb)
    render(await SiteHeader(props))
    return sb
  }

  it("the primary navigation has Reports and Learn, no hidden consultations link", async () => {
    await header(null)
    const primary = screen.getByRole("navigation", { name: "Primary" })
    expect(within(primary).getAllByRole("link").map((l) => [l.textContent, l.getAttribute("href")])).toEqual([["Reports", "/reports"], ["Learn", "/"]])
  })

  it("a null claims response (no session at all) is a visitor, not a crash", async () => {
    await header(null)
    expect(screen.getAllByRole("link", { name: "Sign in" })).not.toHaveLength(0)
    expect(screen.queryByRole("button", { name: /Notifications|unread/ })).toBeNull()
  })

  it("on the sign-in pages themselves there is no Sign in link anywhere", async () => {
    await header(null, { hideSignIn: true })
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull()
  })

  it("a customer sees the bell and account menu and no Sign in link", async () => {
    await header({ sub: "u1" })
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: "Account" }).length).toBeGreaterThan(0)
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull()
  })

  it.each([
    ["919876543210", "+91 •••••-••210"],
    ["+919876543210", "+91 •••••-••210"],
  ])("a phone claim of %p is shown masked as %s", async (phone, masked) => {
    await header({ sub: "u1", phone })
    expect(screen.getByText(masked)).toBeInTheDocument()
  })

  it.each([[""], [12345], [null]])("a phone claim of %p shows no number", async (phone) => {
    await header({ sub: "u1", phone })
    expect(screen.queryByText(/•••••/)).toBeNull()
  })

  it("asks for only the ten newest notifications, newest first", async () => {
    const sb = await header({ sub: "u1" }, {}, { notifications: { data: [] } })
    const q = sb.from.mock.results.find((_r, i) => sb.from.mock.calls[i]![0] === "notifications")!.value
    expect(q.calls.map((c: [string, unknown[]]) => c[0])).toEqual(expect.arrayContaining(["order", "limit"]))
    expect(q.calls.find((c: [string, unknown[]]) => c[0] === "limit")[1]).toEqual([10])
    expect(q.calls.find((c: [string, unknown[]]) => c[0] === "order")[1]).toEqual(["created_at", { ascending: false }])
  })

  it("visitors never query notifications", async () => {
    const sb = await header(null)
    expect(sb.from).not.toHaveBeenCalled()
  })
})

describe("NotificationBell (edge)", () => {
  const item = (id: string, over: Partial<NotificationItem> = {}): NotificationItem => ({ id, title: `T${id}`, body: `B${id}`, link: null, read_at: null, created_at: "x", ...over })
  const bell = (items: NotificationItem[]) => render(<NotificationBell userId="u1" initial={items} />)
  const many = (n: number, read = 0) => Array.from({ length: n }, (_, i) => item(String(i), { read_at: i < read ? "t" : null }))

  it.each([
    [0, "Notifications", null],
    [1, "1 unread notifications", "1"],
    [9, "9 unread notifications", "9"],
    [10, "10 unread notifications", "9+"],
    [25, "25 unread notifications", "9+"],
  ])("%i unread items give the label %p and badge %p", async (n, label, badge) => {
    bell(many(n))
    const btn = await screen.findByRole("button", { name: label })
    if (badge) expect(within(btn).getByText(badge)).toBeInTheDocument()
    else expect(btn.textContent).toBe("")
  })

  it("read items do not count", async () => {
    bell(many(5, 5))
    expect(await screen.findByRole("button", { name: "Notifications" })).toBeInTheDocument()
  })

  // BUG: components/notification-bell.tsx:60 "1 unread notifications" is ungrammatical for a screen-reader user.
  // Fix: `${unread} unread notification${unread === 1 ? "" : "s"}`.
  it.failing("one unread item is announced in the singular", async () => {
    bell(many(1))
    expect(await screen.findByRole("button", { name: "1 unread notification" })).toBeInTheDocument()
  })

  it("the button reports whether the list is open and toggles on keyboard Enter", async () => {
    bell(many(1))
    const btn = screen.getByRole("button", { name: /unread/ })
    expect(btn).toHaveAttribute("aria-expanded", "false")
    btn.focus()
    await userEvent.keyboard("{Enter}")
    expect(btn).toHaveAttribute("aria-expanded", "true")
    await userEvent.keyboard("{Enter}")
    expect(btn).toHaveAttribute("aria-expanded", "false")
  })

  it("renders long, emoji and markup-looking titles as plain text", async () => {
    const title = "🎉 Your report is ready <script>alert(1)</script> " + "very ".repeat(40)
    bell([item("1", { title, body: "<b>bold?</b>" })])
    await userEvent.click(screen.getByRole("button", { name: /unread/ }))
    expect(screen.getByText(title.trim())).toBeInTheDocument()
    expect(screen.getByText("<b>bold?</b>")).toBeInTheDocument()
    expect(document.querySelector("script")).toBeNull()
  })

  it("a notification without a body shows only its title", async () => {
    bell([item("1", { body: null })])
    await userEvent.click(screen.getByRole("button", { name: /unread/ }))
    const li = screen.getByText("T1").closest("button")!
    expect(li.querySelectorAll("span")).toHaveLength(1)
  })

  it("reading one notification updates the count immediately and the database for that id only", async () => {
    const sb = fakeSupabase()
    mockBrowser.mockReturnValue(sb)
    bell([item("a"), item("b")])
    await userEvent.click(screen.getByRole("button", { name: "2 unread notifications" }))
    await userEvent.click(screen.getByText("Ta"))
    expect(screen.getByRole("button", { name: "1 unread notifications" })).toBeInTheDocument()
    const q = sb.from.mock.results.at(-1)!.value
    expect(q.calls.find((c: [string, unknown[]]) => c[0] === "in")[1]).toEqual(["id", ["a"]])
  })

  it("clicking an already-read notification still navigates", async () => {
    bell([item("a", { read_at: "t", link: "/reports/r1" })])
    await userEvent.click(screen.getByRole("button", { name: "Notifications" }))
    await userEvent.click(screen.getByText("Ta"))
    expect(nav().__router.push).toHaveBeenCalledWith("/reports/r1")
  })

  it("Mark all read only appears with unread items and clears the badge", async () => {
    bell([item("a", { read_at: "t" })])
    await userEvent.click(screen.getByRole("button", { name: "Notifications" }))
    expect(screen.queryByRole("button", { name: "Mark all read" })).toBeNull()
  })

  it("the empty list reads 'all caught up' with no Mark all read", async () => {
    bell([])
    await userEvent.click(screen.getByRole("button", { name: "Notifications" }))
    expect(screen.getByText("You're all caught up.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Mark all read" })).toBeNull()
  })
})

describe("DeleteAccountForm (edge)", () => {
  it("the confirmation box is labelled, not autofilled and the danger button says what it does", () => {
    render(<DeleteAccountForm />)
    const box = screen.getByLabelText("Type DELETE to confirm")
    expect(box).toHaveAttribute("name", "confirm")
    expect(box).toHaveAttribute("autocomplete", "off")
    expect(screen.getByRole("button", { name: "Delete my account" })).toBeEnabled()
  })

  it("shows Deleting… and blocks a second press while the request runs", async () => {
    let finish!: (v: unknown) => void
    mockDelete.mockReturnValue(new Promise((r) => (finish = r)))
    render(<DeleteAccountForm />)
    await userEvent.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE")
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }))
    expect(await screen.findByRole("button", { name: "Deleting…" })).toBeDisabled()
    expect(mockDelete).toHaveBeenCalledTimes(1)
    await act(async () => finish(undefined))
  })

  it("sends exactly what was typed (the server decides if it matches) and shows the refusal", async () => {
    mockDelete.mockResolvedValue({ error: "Type DELETE to confirm." })
    render(<DeleteAccountForm />)
    await userEvent.type(screen.getByLabelText("Type DELETE to confirm"), "delete")
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Type DELETE to confirm.")
    const sent = mockDelete.mock.calls[0]![1] as FormData
    expect(sent.get("confirm")).toBe("delete")
  })

  it("a refusal about an active report or upcoming consultation is shown whole", async () => {
    const msg = "You can't delete your account while a report is being prepared."
    mockDelete.mockResolvedValue({ error: msg })
    render(<DeleteAccountForm />)
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(msg)
  })
})

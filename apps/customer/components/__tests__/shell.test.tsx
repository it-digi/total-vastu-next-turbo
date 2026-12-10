import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { fakeSupabase, nav } from "../../test-utils/supabase"

const mockBrowser = jest.fn()
const mockServer = jest.fn()
const mockDelete = jest.fn()
jest.mock("../../lib/supabase/client", () => ({ createClient: (...a: unknown[]) => mockBrowser(...a) }))
jest.mock("../../lib/supabase/server", () => ({ createClient: (...a: unknown[]) => mockServer(...a) }))
jest.mock("../../app/actions/auth", () => ({ signOut: jest.fn() }))
jest.mock("../../app/account/actions", () => ({ deleteAccount: (...a: unknown[]) => mockDelete(...a) }))

import { AccountMenu } from "../account-menu"
import { DevOtpNotice, PhoneEmblem, PrivacyNotice } from "../auth/auth-parts"
import { DeleteAccountForm } from "../delete-account-form"
import { Logo } from "../logo"
import { MobileMenu } from "../mobile-menu"
import { NotificationBell, type NotificationItem } from "../notification-bell"
import { LegalFooter } from "../page-shell"
import { PrintButton } from "../print-button"
import { RealtimeRefresh } from "../realtime-refresh"
import { SiteHeader } from "../site-header"

beforeEach(() => jest.clearAllMocks())

describe("small shell pieces", () => {
  it("Logo links home", () => {
    render(<Logo />)
    expect(screen.getByRole("link", { name: "Total Vastu home" })).toHaveAttribute("href", "/")
  })
  it("PrintButton opens the print dialog", () => {
    window.print = jest.fn()
    render(<PrintButton />)
    fireEvent.click(screen.getByRole("button", { name: /print/i }))
    expect(window.print).toHaveBeenCalled()
  })
  it("auth parts: privacy note, emblem, and the dev code notice only when stubbed", () => {
    const { rerender } = render(
      <>
        <PhoneEmblem />
        <PrivacyNotice />
        <DevOtpNotice />
      </>,
    )
    expect(screen.getByText(/encrypted and used only for authentication/)).toBeInTheDocument()
    expect(screen.queryByRole("note")).toBeNull()
    rerender(<DevOtpNotice code="123456" env="staging" />)
    expect(screen.getByRole("note")).toHaveTextContent("Staging mode")
    rerender(<DevOtpNotice code="123456" env="development" />)
    expect(screen.getByRole("note")).toHaveTextContent("Development mode")
  })
  it("LegalFooter shows the left text and the legal links", () => {
    render(<LegalFooter left="© 2026" />)
    expect(screen.getByText("© 2026")).toBeInTheDocument()
    expect(screen.getByText("Privacy Policy")).toBeInTheDocument()
  })
})

describe("menus", () => {
  it("AccountMenu masks the phone number and links to the account page", () => {
    render(<AccountMenu phone="+919876543210" />)
    expect(screen.getByText("+91 •••••-••210")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute("href", "/account")
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument()
  })
  it("AccountMenu without a phone shows no number", () => {
    render(<AccountMenu phone={null} />)
    expect(screen.queryByText(/•/)).toBeNull()
  })
  it("AccountMenu closes on outside click, Escape, and link click, but stays open on inside click", async () => {
    const { container } = render(
      <div onClick={(e) => { if (e.target instanceof Element && e.target.closest("a")) e.preventDefault() }}>
        <AccountMenu phone="+919876543210" />
        <button type="button">Outside</button>
      </div>,
    )
    const details = container.querySelector("details")!
    await userEvent.click(details.querySelector("summary")!)
    expect(details.open).toBe(true)

    await userEvent.click(screen.getByText("+91 •••••-••210"))
    expect(details.open).toBe(true)

    await userEvent.click(screen.getByRole("button", { name: "Outside" }))
    expect(details.open).toBe(false)

    await userEvent.click(details.querySelector("summary")!)
    expect(details.open).toBe(true)
    await userEvent.keyboard("{Escape}")
    expect(details.open).toBe(false)

    await userEvent.click(details.querySelector("summary")!)
    expect(details.open).toBe(true)
    await userEvent.click(screen.getByRole("link", { name: "Account" }))
    expect(details.open).toBe(false)
  })
  const links = [{ label: "Reports", href: "/reports" }]
  it("MobileMenu offers sign-in to visitors", () => {
    render(<MobileMenu links={links} signedIn={false} />)
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in")
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull()
  })
  it("MobileMenu offers account and sign-out to customers", () => {
    render(<MobileMenu links={links} signedIn />)
    expect(screen.getByRole("link", { name: "Reports" })).toHaveAttribute("href", "/reports")
    expect(screen.getByRole("link", { name: "Account" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument()
  })
  it("MobileMenu closes on outside click and Escape", async () => {
    const { container } = render(
      <div>
        <MobileMenu links={links} signedIn />
        <button type="button">Outside</button>
      </div>,
    )
    const details = container.querySelector("details")!
    await userEvent.click(details.querySelector("summary")!)
    expect(details.open).toBe(true)

    await userEvent.click(screen.getByRole("button", { name: "Outside" }))
    expect(details.open).toBe(false)

    await userEvent.click(details.querySelector("summary")!)
    expect(details.open).toBe(true)
    await userEvent.keyboard("{Escape}")
    expect(details.open).toBe(false)
  })
})

describe("SiteHeader", () => {
  const header = async (opts: Parameters<typeof fakeSupabase>[0], active?: "Reports") => {
    mockServer.mockResolvedValue(fakeSupabase(opts))
    mockBrowser.mockReturnValue(fakeSupabase())
    render(await SiteHeader({ active }))
  }
  it("visitors see a sign-in link and no notifications", async () => {
    await header({ userId: null })
    expect(screen.getAllByRole("link", { name: "Sign in" }).length).toBeGreaterThan(0)
    expect(screen.queryByRole("button", { name: /notifications/i })).toBeNull()
    expect(screen.queryByRole("link", { name: "Consultations" })).toBeNull()
  })
  it("customers see their notifications, and the active tab is highlighted", async () => {
    await header({ userId: "u1", tables: { notifications: { data: [{ id: "n1", title: "Report ready", body: null, link: null, read_at: null, created_at: "x" }] } } }, "Reports")
    expect(screen.getByRole("button", { name: "1 unread notifications" })).toBeInTheDocument()
    expect(screen.getByRole("navigation", { name: "Primary" }).querySelector("a.text-orange-600")).toHaveTextContent("Reports")
  })
  it("a customer with no notification rows still renders", async () => {
    await header({ userId: "u1", tables: { notifications: { data: null } } })
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument()
  })
})

describe("NotificationBell", () => {
  const item = (id: string, over: Partial<NotificationItem> = {}): NotificationItem => ({ id, title: `T${id}`, body: `B${id}`, link: null, read_at: null, created_at: "x", ...over })
  let sb: ReturnType<typeof fakeSupabase>
  let onInsert: (p: { new: NotificationItem }) => void
  beforeEach(() => {
    sb = fakeSupabase()
    sb.channel.mockImplementation((() => {
      const ch = {
        on: jest.fn((_e: string, _f: unknown, cb: typeof onInsert) => {
          onInsert = cb
          return ch
        }),
        subscribe: jest.fn(() => ch),
      }
      return ch
    }) as never)
    mockBrowser.mockReturnValue(sb)
  })

  it("shows the unread count (capped at 9+) and an empty state", async () => {
    const { unmount } = render(<NotificationBell userId="u" initial={[]} />)
    await userEvent.click(screen.getByRole("button", { name: "Notifications" }))
    expect(screen.getByText("You're all caught up.")).toBeInTheDocument()
    unmount()
    render(<NotificationBell userId="u" initial={Array.from({ length: 11 }, (_, i) => item(String(i)))} />)
    expect(screen.getByText("9+")).toBeInTheDocument()
  })
  it("marks one notification read, closes, and follows its link", async () => {
    render(<NotificationBell userId="u" initial={[item("1", { link: "/reports/1" }), item("2", { read_at: "t" })]} />)
    await userEvent.click(screen.getByRole("button", { name: "1 unread notifications" }))
    await userEvent.click(screen.getByRole("button", { name: /T1/ }))
    expect(nav().__router.push).toHaveBeenCalledWith("/reports/1")
    expect(sb.from).toHaveBeenCalledWith("notifications")
    expect(screen.queryByText("Mark all read")).toBeNull()
  })
  it("marks everything read at once", async () => {
    render(<NotificationBell userId="u" initial={[item("1"), item("2")]} />)
    await userEvent.click(screen.getByRole("button", { name: "2 unread notifications" }))
    await userEvent.click(screen.getByText("Mark all read"))
    await waitFor(() => expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument())
  })
  it("a notification without a link only closes the list", async () => {
    render(<NotificationBell userId="u" initial={[item("1")]} />)
    await userEvent.click(screen.getByRole("button", { name: "1 unread notifications" }))
    await userEvent.click(screen.getByRole("button", { name: /T1/ }))
    expect(nav().__router.push).not.toHaveBeenCalled()
  })
  it("closes when clicking outside or pressing Escape, and stays open when clicking inside", async () => {
    render(
      <div>
        <NotificationBell userId="u" initial={[item("1")]} />
        <button type="button">Outside</button>
      </div>,
    )
    const trigger = screen.getByRole("button", { name: "1 unread notifications" })
    await userEvent.click(trigger)
    expect(screen.getByText("Notifications")).toBeInTheDocument()

    await userEvent.click(screen.getByText("Notifications"))
    expect(screen.getByText("Notifications")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Outside" }))
    expect(screen.queryByText("Notifications")).toBeNull()
    expect(trigger).toHaveAttribute("aria-expanded", "false")

    await userEvent.click(trigger)
    expect(screen.getByText("Notifications")).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    expect(screen.queryByText("Notifications")).toBeNull()
  })
  it("joins the realtime channel only after the signed-in token is attached (otherwise the server sees an anonymous socket)", async () => {
    render(<NotificationBell userId="u" initial={[]} />)
    await waitFor(() => expect(sb.channel).toHaveBeenCalledWith("notifications:u"))
    expect(sb.realtime.setAuth).toHaveBeenCalledWith("token")
    expect(sb.realtime.setAuth.mock.invocationCallOrder[0]).toBeLessThan(sb.channel.mock.invocationCallOrder[0]!)
  })
  it("a signed-out session joins without a token and an unmount before it is ready never subscribes", async () => {
    sb.auth.getSession.mockResolvedValue({ data: { session: null } } as never)
    const { unmount } = render(<NotificationBell userId="u" initial={[]} />)
    await waitFor(() => expect(sb.channel).toHaveBeenCalled())
    expect(sb.realtime.setAuth).not.toHaveBeenCalled()
    unmount()
    sb.channel.mockClear()
    const again = render(<NotificationBell userId="u" initial={[]} />)
    again.unmount()
    await act(async () => undefined)
    expect(sb.channel).not.toHaveBeenCalled()
  })
  it("shows a new notification the moment it arrives, keeping the newest ten", async () => {
    render(<NotificationBell userId="u" initial={Array.from({ length: 10 }, (_, i) => item(`o${i}`, { read_at: "t" }))} />)
    await waitFor(() => expect(onInsert).toBeDefined())
    act(() => onInsert({ new: item("new") }))
    expect(screen.getByRole("button", { name: "1 unread notifications" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "1 unread notifications" }))
    expect(screen.getByText("Tnew")).toBeInTheDocument()
    expect(screen.queryByText("To9")).toBeNull()
  })
  it("leaves the realtime channel on unmount", async () => {
    const { unmount } = render(<NotificationBell userId="u" initial={[]} />)
    await waitFor(() => expect(sb.channel).toHaveBeenCalled())
    unmount()
    expect(sb.removeChannel).toHaveBeenCalled()
  })
})

describe("RealtimeRefresh", () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())
  it("refreshes the page once for a burst of changes, and unsubscribes", async () => {
    const sb = fakeSupabase()
    let fire: () => void = () => undefined
    sb.channel.mockImplementation((() => {
      const ch = { on: jest.fn((_e: string, _f: unknown, cb: () => void) => ((fire = cb), ch)), subscribe: jest.fn(() => ch) }
      return ch
    }) as never)
    mockBrowser.mockReturnValue(sb)
    const { unmount } = render(<RealtimeRefresh channel="c" watch={[{ table: "orders" }, { table: "bookings", event: "UPDATE", filter: "x=eq.1" }]} />)
    await act(async () => undefined)
    expect(sb.realtime.setAuth).toHaveBeenCalledWith("token")
    fire()
    fire()
    fire()
    act(() => void jest.advanceTimersByTime(300))
    expect(nav().__router.refresh).toHaveBeenCalledTimes(1)
    unmount()
    expect(sb.removeChannel).toHaveBeenCalled()
  })
})

describe("DeleteAccountForm", () => {
  it("shows the server's refusal", async () => {
    mockDelete.mockResolvedValue({ error: "Type DELETE to confirm." })
    render(<DeleteAccountForm />)
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Type DELETE to confirm.")
    expect(mockDelete).toHaveBeenCalled()
  })
})

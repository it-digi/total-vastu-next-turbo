import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const mockQuote = jest.fn()
const mockPay = jest.fn()
jest.mock("../../app/payments/actions", () => ({ quoteCheckout: (...a: unknown[]) => mockQuote(...a), payNow: (...a: unknown[]) => mockPay(...a) }))

import { PaymentPanel } from "../payments/payment-panel"

type Quote = { basePaise: number; discountPaise: number; totalPaise: number }
const quote = (over: Partial<Quote> = {}): { quote: Quote } => ({ quote: { basePaise: 299900, discountPaise: 0, totalPaise: 299900, ...over } })
const nextTick = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))

const panel = (p: Partial<React.ComponentProps<typeof PaymentPanel>> = {}) => {
  const onPaid = jest.fn()
  const view = render(<PaymentPanel purpose="report_order" refId="o1" onPaid={onPaid} {...p} />)
  return { onPaid, ...view }
}
const payButton = () => screen.getByRole("button", { name: /^(Pay|Processing)/ })
const openCoupon = async () => userEvent.click(await screen.findByRole("button", { name: /Apply Coupon|Change Coupon/ }))

beforeEach(() => {
  jest.clearAllMocks()
  mockQuote.mockResolvedValue(quote())
  mockPay.mockResolvedValue({ ok: true })
})

describe("PaymentPanel loading and quote errors", () => {
  it("while the quote is loading there is a dash for the price, a disabled generic Pay button and no error", async () => {
    mockQuote.mockReturnValue(new Promise(() => undefined))
    panel()
    expect(screen.getByText("—")).toBeInTheDocument()
    expect(payButton()).toBeDisabled()
    expect(payButton()).toHaveTextContent(/^Pay$/)
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("a failed quote leaves Pay disabled and shows only the server's message", async () => {
    mockQuote.mockResolvedValue({ error: "This order can't be paid for." })
    panel()
    expect(await screen.findByRole("alert")).toHaveTextContent("This order can't be paid for.")
    expect(payButton()).toBeDisabled()
    expect(screen.getByText("—")).toBeInTheDocument()
  })

  it("a failed quote with no message shows no empty alert box", async () => {
    mockQuote.mockResolvedValue({})
    panel()
    await nextTick()
    expect(screen.queryByRole("alert")).toBeNull()
    expect(payButton()).toBeDisabled()
  })

  // BUG: components/payments/payment-panel.tsx:37 `quoteCheckout(...).then(...)` has no catch. If the server action rejects
  // (network drop) the promise is unhandled, the price stays "—" and the customer is never told why Pay is disabled.
  // (it.skip, not it.failing: the unhandled rejection is reported by jest as a separate failure of the run.)
  it.skip("a network failure while quoting is explained instead of leaving a silent disabled button", async () => {
    mockQuote.mockRejectedValue(new Error("network"))
    panel()
    expect(await screen.findByRole("alert")).toBeInTheDocument()
  })

  it("does not quote at all without a reference (draft not saved yet)", async () => {
    panel({ refId: null })
    await nextTick()
    expect(mockQuote).not.toHaveBeenCalled()
    expect(payButton()).toBeDisabled()
  })

  it("quotes again when the reference changes", async () => {
    const { rerender, onPaid } = panel()
    await screen.findByRole("button", { name: "Pay ₹2,999" })
    mockQuote.mockResolvedValue(quote({ basePaise: 150000, totalPaise: 150000 }))
    rerender(<PaymentPanel purpose="report_order" refId="o2" onPaid={onPaid} />)
    expect(await screen.findByRole("button", { name: "Pay ₹1,500" })).toBeInTheDocument()
    expect(mockQuote).toHaveBeenLastCalledWith({ purpose: "report_order", ref: "o2" })
  })

  // BUG: payment-panel.tsx:37 keeps the previous reference's quote while the new one loads, so Pay stays enabled with a price
  // that belongs to another order. Fix: setQuote(null) at the start of the effect.
  it.failing("while a new reference is being quoted the old price is not offered for payment", async () => {
    const { rerender, onPaid } = panel()
    await screen.findByRole("button", { name: "Pay ₹2,999" })
    mockQuote.mockReturnValue(new Promise(() => undefined))
    rerender(<PaymentPanel purpose="report_order" refId="o2" onPaid={onPaid} />)
    expect(payButton()).toBeDisabled()
  })

  it("a late quote for an unmounted panel is ignored without errors", async () => {
    let resolve!: (v: unknown) => void
    mockQuote.mockReturnValue(new Promise((r) => (resolve = r)))
    const errors = jest.spyOn(console, "error").mockImplementation(() => undefined)
    const { unmount } = panel()
    unmount()
    await act(async () => resolve(quote()))
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
  })
})

describe("PaymentPanel labels and amounts", () => {
  it.each([
    [undefined, "Report Price"],
    ["Session Fee", "Session Fee"],
  ])("price label %p shows %p", async (priceLabel, text) => {
    panel({ priceLabel })
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it("passes the purpose through to the quote (consultation)", async () => {
    panel({ purpose: "consultation", refId: "b1" })
    await screen.findByRole("button", { name: /Pay ₹/ })
    expect(mockQuote).toHaveBeenCalledWith({ purpose: "consultation", ref: "b1" })
  })

  it("a coupon that makes the order free offers a zero-rupee payment, not a disabled one", async () => {
    panel()
    await screen.findByRole("button", { name: "Pay ₹2,999" })
    mockQuote.mockResolvedValue(quote({ discountPaise: 299900, totalPaise: 0 }))
    await openCoupon()
    await userEvent.type(screen.getByLabelText("Coupon code"), "FREE")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(await screen.findByRole("button", { name: "Pay ₹0" })).toBeEnabled()
    expect(screen.getByText("− ₹2,999")).toBeInTheDocument()
  })

  it("lakh formatting for large prices", async () => {
    mockQuote.mockResolvedValue(quote({ basePaise: 123456700, totalPaise: 123456700 }))
    panel()
    expect(await screen.findByRole("button", { name: "Pay ₹12,34,567" })).toBeInTheDocument()
  })

  // BUG: lib/data.ts:6 inrFromPaise gives "₹2,699.1"; the tax invoice prints "₹2,699.10". Money needs two decimals once it has any.
  it.failing("a discounted total with odd paise keeps two decimals", async () => {
    mockQuote.mockResolvedValue(quote({ discountPaise: 29990, totalPaise: 269910 }))
    panel()
    expect(await screen.findByRole("button", { name: "Pay ₹2,699.10" })).toBeInTheDocument()
  })

  it("lists the three payment methods, UPI preselected and marked fastest", async () => {
    panel()
    const group = screen.getByRole("group", { name: "Payment Method" })
    expect(group).toBeInTheDocument()
    const radios = screen.getAllByRole("radio")
    expect(radios.map((r) => (r as HTMLInputElement).value)).toEqual(["upi", "card", "netbanking"])
    expect(radios[0]).toBeChecked()
    expect(screen.getByText("FASTEST")).toBeInTheDocument()
    await nextTick()
  })
})

describe("PaymentPanel coupons", () => {
  const ready = async () => {
    panel()
    await screen.findByRole("button", { name: "Pay ₹2,999" })
    mockQuote.mockClear()
  }

  it("types are upper-cased in the box and sent trimmed", async () => {
    await ready()
    mockQuote.mockResolvedValue(quote({ discountPaise: 100, totalPaise: 299800 }))
    await openCoupon()
    const box = screen.getByLabelText("Coupon code")
    await userEvent.type(box, "  save10 ")
    expect(box).toHaveValue("  SAVE10 ")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(mockQuote).toHaveBeenCalledWith({ purpose: "report_order", ref: "o1", coupon: "SAVE10" })
    expect(await screen.findByText("Coupon SAVE10")).toBeInTheDocument()
  })

  it("the coupon box is capped at 32 characters and is a labelled field", async () => {
    await ready()
    await openCoupon()
    const box = screen.getByLabelText("Coupon code")
    expect(box).toHaveAttribute("maxLength", "32")
    expect(box).toHaveAttribute("placeholder", "Coupon code")
  })

  it.each(["", "   ", "\t"])("applying the blank code %p does nothing", async (blank) => {
    await ready()
    await openCoupon()
    if (blank) fireEvent.change(screen.getByLabelText("Coupon code"), { target: { value: blank } })
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(mockQuote).not.toHaveBeenCalled()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("an invalid coupon shows the server's reason, keeps the typed code and the undiscounted price", async () => {
    await ready()
    mockQuote.mockResolvedValue({ error: "This coupon has expired." })
    await openCoupon()
    await userEvent.type(screen.getByLabelText("Coupon code"), "old10")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("This coupon has expired.")
    expect(screen.getByLabelText("Coupon code")).toHaveValue("OLD10")
    expect(screen.getByRole("button", { name: "Pay ₹2,999" })).toBeEnabled()
    expect(screen.queryByText(/^Coupon /)).toBeNull()
  })

  it("a second try clears the earlier error and applies the good code", async () => {
    await ready()
    mockQuote.mockResolvedValueOnce({ error: "Invalid coupon." }).mockResolvedValueOnce(quote({ discountPaise: 1000, totalPaise: 298900 }))
    await openCoupon()
    await userEvent.type(screen.getByLabelText("Coupon code"), "x")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    await screen.findByRole("alert")
    await userEvent.clear(screen.getByLabelText("Coupon code"))
    await userEvent.type(screen.getByLabelText("Coupon code"), "good")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(await screen.findByText("Coupon GOOD")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).toBeNull()
    expect(screen.queryByLabelText("Coupon code")).toBeNull()
  })

  it("the applied code is what gets charged: payNow receives it upper-cased with the chosen method", async () => {
    await ready()
    mockQuote.mockResolvedValue(quote({ discountPaise: 29990, totalPaise: 269910 }))
    await openCoupon()
    await userEvent.type(screen.getByLabelText("Coupon code"), "welcome10")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    await screen.findByText("Coupon WELCOME10")
    await userEvent.click(screen.getByLabelText(/Net Banking/))
    await userEvent.click(screen.getByRole("button", { name: /^Pay/ }))
    expect(mockPay).toHaveBeenCalledWith({ purpose: "report_order", ref: "o1", coupon: "WELCOME10", method: "netbanking" })
  })

  it("after a coupon is applied a rejected replacement leaves the first discount in force", async () => {
    await ready()
    mockQuote.mockResolvedValueOnce(quote({ discountPaise: 1000, totalPaise: 298900 })).mockResolvedValueOnce({ error: "Nope" })
    await openCoupon()
    await userEvent.type(screen.getByLabelText("Coupon code"), "first")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    await screen.findByText("Coupon FIRST")
    await userEvent.click(screen.getByRole("button", { name: "Change Coupon" }))
    await userEvent.clear(screen.getByLabelText("Coupon code"))
    await userEvent.type(screen.getByLabelText("Coupon code"), "second")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Nope")
    expect(screen.getByText("Coupon FIRST")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: /^Pay/ }))
    expect(mockPay).toHaveBeenCalledWith(expect.objectContaining({ coupon: "FIRST" }))
  })

  it("a coupon worth nothing shows no discount line", async () => {
    await ready()
    mockQuote.mockResolvedValue(quote({ discountPaise: 0 }))
    await openCoupon()
    await userEvent.type(screen.getByLabelText("Coupon code"), "zero")
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    await waitFor(() => expect(screen.queryByLabelText("Coupon code")).toBeNull())
    expect(screen.queryByText(/^Coupon /)).toBeNull()
    expect(screen.queryByText("Total")).toBeNull()
  })

  // BUG: payment-panel.tsx:92 the coupon box is not inside a form, so pressing Enter after typing a code does nothing;
  // the customer has to find the Apply button. Fix: wrap in a <form onSubmit> (and make Apply a submit button).
  it.failing("pressing Enter in the coupon box applies it", async () => {
    await ready()
    mockQuote.mockResolvedValue(quote({ discountPaise: 1000, totalPaise: 298900 }))
    await openCoupon()
    await userEvent.type(screen.getByLabelText("Coupon code"), "enter{Enter}")
    await waitFor(() => expect(mockQuote).toHaveBeenCalled())
  })
})

describe("PaymentPanel paying", () => {
  const ready = async (p: Partial<React.ComponentProps<typeof PaymentPanel>> = {}) => {
    const r = panel(p)
    await screen.findByRole("button", { name: "Pay ₹2,999" })
    return r
  }

  it.each([
    ["UPI", "upi"],
    ["Credit / Debit Card", "card"],
    ["Net Banking", "netbanking"],
  ])("choosing %s pays with method %s", async (label, method) => {
    await ready()
    await userEvent.click(screen.getByLabelText(new RegExp(label.replace(/[/]/g, "\\/"))))
    await userEvent.click(screen.getByRole("button", { name: "Pay ₹2,999" }))
    expect(mockPay).toHaveBeenCalledWith({ purpose: "report_order", ref: "o1", coupon: undefined, method })
  })

  it("shows Processing… and cannot be pressed again while the payment is running", async () => {
    let finish!: (v: unknown) => void
    mockPay.mockReturnValue(new Promise((r) => (finish = r)))
    const { onPaid } = await ready()
    await userEvent.click(screen.getByRole("button", { name: "Pay ₹2,999" }))
    expect(payButton()).toHaveTextContent("Processing…")
    expect(payButton()).toBeDisabled()
    await userEvent.click(payButton())
    expect(mockPay).toHaveBeenCalledTimes(1)
    await act(async () => finish({ ok: true }))
    expect(onPaid).toHaveBeenCalledTimes(1)
  })

  it("after a successful payment the button stays locked so a second charge is impossible", async () => {
    const { onPaid } = await ready()
    await userEvent.click(screen.getByRole("button", { name: "Pay ₹2,999" }))
    await waitFor(() => expect(onPaid).toHaveBeenCalled())
    await userEvent.click(payButton())
    await userEvent.click(payButton())
    expect(mockPay).toHaveBeenCalledTimes(1)
    expect(onPaid).toHaveBeenCalledTimes(1)
  })

  it("a failed payment re-enables Pay; the retry clears the old alert and can succeed", async () => {
    mockPay.mockResolvedValueOnce({ error: "Your bank declined the payment." }).mockResolvedValueOnce({ ok: true })
    const { onPaid } = await ready()
    await userEvent.click(screen.getByRole("button", { name: "Pay ₹2,999" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Your bank declined the payment.")
    expect(payButton()).toBeEnabled()
    await userEvent.click(payButton())
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole("alert")).toBeNull()
    expect(mockPay).toHaveBeenCalledTimes(2)
  })

  it("a failure without a message still says the payment failed", async () => {
    mockPay.mockResolvedValue({ ok: false })
    await ready()
    await userEvent.click(screen.getByRole("button", { name: "Pay ₹2,999" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Payment failed.")
  })

  it("a method picked after a failure is the one used on retry", async () => {
    mockPay.mockResolvedValueOnce({ error: "x" }).mockResolvedValueOnce({ ok: true })
    await ready()
    await userEvent.click(screen.getByRole("button", { name: "Pay ₹2,999" }))
    await screen.findByRole("alert")
    await userEvent.click(screen.getByLabelText(/Credit/))
    await userEvent.click(payButton())
    expect(mockPay).toHaveBeenLastCalledWith(expect.objectContaining({ method: "card" }))
  })

  it("a disabled panel (e.g. no floor plan yet) never calls the server even on click", async () => {
    await ready({ disabled: true })
    fireEvent.click(payButton())
    expect(mockPay).not.toHaveBeenCalled()
  })

  it("a null total never pays: even a forced click is ignored", async () => {
    mockQuote.mockResolvedValue({ error: "no" })
    panel()
    await screen.findByRole("alert")
    fireEvent.click(payButton())
    expect(mockPay).not.toHaveBeenCalled()
  })

  // BUG: payment-panel.tsx:64 `await payNow(...)` has no try/catch, so if the server action rejects (network drop mid-payment)
  // `paying` stays true forever: the button says "Processing…", is disabled and no error is shown. Fix: try/catch/finally.
  // (it.skip, not it.failing: the unhandled rejection is reported by jest as a separate failure of the run.)
  it.skip("a payment request that throws lets the customer see an error and try again", async () => {
    mockPay.mockRejectedValue(new Error("network"))
    await ready()
    await userEvent.click(screen.getByRole("button", { name: "Pay ₹2,999" }))
    expect(await screen.findByRole("alert")).toBeInTheDocument()
    expect(payButton()).toBeEnabled()
  })

  it("the secure-payment reassurance is always visible", async () => {
    await ready()
    expect(screen.getByText(/100% Secure/)).toBeInTheDocument()
  })
})

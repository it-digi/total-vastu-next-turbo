import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { nav } from "../../test-utils/supabase"

const mockRequest = jest.fn()
const mockVerify = jest.fn()
jest.mock("../../app/actions/auth", () => ({ requestOtp: (...a: unknown[]) => mockRequest(...a), verifyOtp: (...a: unknown[]) => mockVerify(...a), signOut: jest.fn() }))
jest.mock("../site-header", () => ({ SiteHeader: () => <header /> }))

import { PhoneSignIn } from "../auth/phone-sign-in"
import { PhoneVerification } from "../auth/phone-verification"

beforeEach(() => jest.clearAllMocks())

describe("PhoneSignIn", () => {
  const phone = () => screen.getByPlaceholderText("Enter phone number")
  const send = () => screen.getByRole("button", { name: /verification code|Sending/ })

  it("only allows a valid Indian mobile number to be submitted", async () => {
    render(<PhoneSignIn />)
    expect(send()).toBeDisabled()
    await userEvent.type(phone(), "12345")
    expect(send()).toBeDisabled()
    await userEvent.clear(phone())
    await userEvent.type(phone(), "98765 43210")
    expect(send()).toBeEnabled()
  })
  it("sends the code and continues to verification, keeping the return path", async () => {
    mockRequest.mockResolvedValue({ ok: true })
    nav().useSearchParams.mockReturnValue(new URLSearchParams("next=/reports"))
    render(<PhoneSignIn devOtp="123456" env="development" />)
    expect(screen.getByRole("note")).toHaveTextContent("123456")
    await userEvent.type(phone(), "9876543210")
    await userEvent.click(send())
    await waitFor(() => expect(nav().__router.push).toHaveBeenCalledWith("/sign-in/verify?phone=%2B919876543210&next=%2Freports"))
  })
  it.each([
    ["rate_limited", /Too many attempts/],
    ["send_failed", /couldn't send the code/],
  ])("explains a %s failure", async (error, text) => {
    mockRequest.mockResolvedValue({ ok: false, error })
    nav().useSearchParams.mockReturnValue(new URLSearchParams())
    render(<PhoneSignIn />)
    await userEvent.type(phone(), "9876543210")
    await userEvent.click(send())
    expect(await screen.findByRole("alert")).toHaveTextContent(text)
    expect(nav().__router.push).not.toHaveBeenCalled()
  })
})

describe("PhoneVerification", () => {
  const params = (q: string) => nav().useSearchParams.mockReturnValue(new URLSearchParams(q))
  const digit = (i: number) => screen.getByLabelText(`Digit ${i}`)
  const submit = () => screen.getByRole("button", { name: /Verify code|Verifying/ })
  const typeCode = async (code: string) => {
    for (const [i, c] of [...code].entries()) await userEvent.type(digit(i + 1), c)
  }

  beforeEach(() => params("phone=%2B919876543210&next=%2Freports"))

  it("masks the number and starts with Verify disabled", () => {
    render(<PhoneVerification devOtp="123456" env="staging" />)
    expect(screen.getByText("+91 •••••-••210")).toBeInTheDocument()
    expect(submit()).toBeDisabled()
    expect(screen.getByRole("note")).toHaveTextContent("Staging")
  })
  it("a number that is missing or invalid goes back to sign-in", async () => {
    params("")
    render(<PhoneVerification />)
    await waitFor(() => expect(nav().__router.replace).toHaveBeenCalledWith("/sign-in"))
  })
  it("verifies the six digits and goes to the requested page", async () => {
    mockVerify.mockResolvedValue({ ok: true })
    render(<PhoneVerification />)
    await typeCode("123456")
    await userEvent.click(submit())
    await waitFor(() => expect(nav().__router.replace).toHaveBeenCalledWith("/reports"))
    expect(mockVerify).toHaveBeenCalledWith("+919876543210", "123456")
    expect(nav().__router.refresh).toHaveBeenCalled()
  })
  it("a wrong code is explained, the boxes are cleared and focus returns to the first", async () => {
    mockVerify.mockResolvedValue({ ok: false, error: "bad_code" })
    render(<PhoneVerification />)
    await typeCode("000000")
    await userEvent.click(submit())
    expect(await screen.findByRole("alert")).toHaveTextContent("incorrect or has expired")
    expect(digit(1)).toHaveValue("")
    expect(digit(1)).toHaveFocus()
    expect(submit()).toBeDisabled()
  })
  it("pasting the whole code fills every box", async () => {
    render(<PhoneVerification />)
    await userEvent.click(digit(1))
    await userEvent.paste("654321")
    expect([1, 2, 3, 4, 5, 6].map((i) => (digit(i) as HTMLInputElement).value).join("")).toBe("654321")
  })
  it("ignores non-digits and Backspace steps back through the boxes", async () => {
    render(<PhoneVerification />)
    await userEvent.type(digit(1), "a")
    expect(digit(1)).toHaveValue("")
    await userEvent.type(digit(1), "1")
    await userEvent.type(digit(2), "2")
    fireEvent.keyDown(digit(2), { key: "Backspace" })
    expect(digit(2)).toHaveValue("")
    fireEvent.keyDown(digit(2), { key: "Backspace" })
    expect(digit(1)).toHaveValue("")
    fireEvent.keyDown(digit(1), { key: "Enter" })
  })
  it("Resend is locked during the cooldown, then asks for a new code", async () => {
    jest.useFakeTimers()
    try {
      mockRequest.mockResolvedValue({ ok: true })
      render(<PhoneVerification />)
      expect(screen.getByRole("button", { name: "Resend code" })).toBeDisabled()
      expect(screen.getByText("Available in 00:28")).toBeInTheDocument()
      for (let i = 0; i < 28; i++) await act(async () => void jest.advanceTimersByTime(1000))
      const resend = screen.getByRole("button", { name: "Resend code" })
      expect(resend).toBeEnabled()
      await act(async () => void fireEvent.click(resend))
      expect(mockRequest).toHaveBeenCalledWith("+919876543210")
      expect(screen.getByRole("button", { name: "Resend code" })).toBeDisabled()
    } finally {
      jest.useRealTimers()
    }
  })
  it("shows when a resend fails", async () => {
    jest.useFakeTimers()
    try {
      mockRequest.mockResolvedValue({ ok: false, error: "send_failed" })
      render(<PhoneVerification />)
      for (let i = 0; i < 28; i++) await act(async () => void jest.advanceTimersByTime(1000))
      await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Resend code" })))
      expect(screen.getByRole("alert")).toHaveTextContent("couldn't resend")
    } finally {
      jest.useRealTimers()
    }
  })
})

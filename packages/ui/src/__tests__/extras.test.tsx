import { fireEvent, render, screen } from "@testing-library/react"
import { createRef } from "react"
import { Button } from "../button"
import { Card } from "../card"
import { Code } from "../code"
import { UIButton } from "../ui-button"
import { UILabel } from "../ui-label"

test("Button greets from its app when clicked", () => {
  window.alert = jest.fn()
  render(<Button appName="web">Go</Button>)
  fireEvent.click(screen.getByRole("button", { name: "Go" }))
  expect(window.alert).toHaveBeenCalledWith("Hello from your web app!")
})

test("Card links out safely with its title and body", () => {
  render(<Card href="https://example.com" title="Docs">Read</Card>)
  const link = screen.getByRole("link")
  expect(link).toHaveAttribute("rel", "noopener noreferrer")
  expect(link).toHaveTextContent("Docs")
  expect(link).toHaveTextContent("Read")
})

test("Code renders a code element", () => {
  render(<Code className="c">x = 1</Code>)
  expect(screen.getByText("x = 1").tagName).toBe("CODE")
})

test("UILabel forwards its ref and merges classes", () => {
  const ref = createRef<HTMLLabelElement>()
  render(<UILabel ref={ref} className="extra">Name</UILabel>)
  expect(ref.current).toHaveClass("extra", "font-medium")
})

test("UIButton asChild styles the child instead of wrapping it in a button", () => {
  render(<UIButton asChild><a href="/x">Open</a></UIButton>)
  expect(screen.getByRole("link", { name: "Open" })).toHaveClass("inline-flex")
  expect(screen.queryByRole("button")).toBeNull()
})

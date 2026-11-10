jest.mock("server-only", () => ({}))
import { fail, log } from "../logger"

afterEach(() => jest.restoreAllMocks())

test("fail: deliberate SQL error is a warning with customer copy", () => {
  const warn = jest.spyOn(console, "warn").mockImplementation()
  const error = jest.spyOn(console, "error").mockImplementation()
  expect(fail("t", { message: "slot_taken", code: "P0001" })).toMatch(/just booked/)
  expect(warn).toHaveBeenCalledTimes(1)
  expect(error).not.toHaveBeenCalled()
})

test("fail: unexpected error is logged as error with details and falls back", () => {
  const error = jest.spyOn(console, "error").mockImplementation()
  expect(fail("t", { message: "connection refused", code: "08006" })).toMatch(/Something went wrong/)
  expect(error).toHaveBeenCalledWith("[t] request failed", { error: expect.objectContaining({ message: "connection refused", code: "08006" }) })
})

test("log.info prints scope and context", () => {
  const info = jest.spyOn(console, "info").mockImplementation()
  log.info("s", "hello", { id: 1 })
  expect(info).toHaveBeenCalledWith("[s] hello", { id: 1 })
})

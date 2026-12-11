// Unit tests for field encryption (no database needed): node --test tests/sealed.test.ts
import { before, it } from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"
import { assertSealKey, seal, unseal } from "../src/sealed.ts"

before(() => {
  process.env.CONSULTANT_DATA_KEY = randomBytes(32).toString("base64")
})

it("round-trips a value and never stores it in clear", () => {
  const sealed = seal("ABCPE1234F")
  assert.equal(unseal(sealed), "ABCPE1234F")
  assert.ok(!sealed.includes("ABCPE1234F"))
  assert.notEqual(seal("ABCPE1234F"), sealed, "a fresh IV each time")
})

it("rejects a tampered value", () => {
  const parts = seal("123456789012").split(".")
  parts[3] = (parts[3]![0] === "A" ? "B" : "A") + parts[3]!.slice(1)
  assert.throws(() => unseal(parts.join(".")))
})

it("cannot be opened with another key", () => {
  const sealed = seal("123456789012")
  process.env.CONSULTANT_DATA_KEY = randomBytes(32).toString("base64")
  assert.throws(() => unseal(sealed))
})

it("refuses a missing or short key", () => {
  const key = process.env.CONSULTANT_DATA_KEY
  process.env.CONSULTANT_DATA_KEY = randomBytes(16).toString("base64")
  assert.throws(assertSealKey, /32 bytes/)
  delete process.env.CONSULTANT_DATA_KEY
  assert.throws(assertSealKey, /Missing/)
  process.env.CONSULTANT_DATA_KEY = key
})

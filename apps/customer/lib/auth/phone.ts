/** 10-digit Indian mobile -> E.164. Returns null when invalid. */
export function toE164(input: string): string | null {
  const digits = input.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "")
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null
}

export function maskPhone(e164: string) {
  const d = e164.replace(/\D/g, "").slice(-10)
  return `+91 •••••-••${d.slice(-3)}`
}

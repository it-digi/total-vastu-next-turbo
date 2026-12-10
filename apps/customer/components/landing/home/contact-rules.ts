// Contact form rules, shared by the browser (live feedback) and the server action (the real gate).

export const FIELDS = ["name", "phone", "email", "topic", "message"] as const
export type Field = (typeof FIELDS)[number]

export const TOPICS = ["Home Vastu solution", "Talk to a Vastu consultant", "Industrial or commercial Vastu", "Something else"]

export const LIMITS = { name: 60, email: 254, message: 1000 } as const

// ---------- Name ----------
// Any script (Latin with accents, Devanagari, Tamil, Bengali...), with the marks and joiners Indian scripts need.
const LETTER = "\\p{L}\\p{M}\\u200C\\u200D"
// Words of letters joined by one space, hyphen or apostrophe, or an initial's dot ("A. R. Rahman"); optional final dot ("Jr.").
const NAME = new RegExp(`^\\p{L}[${LETTER}]*(?:(?:[ '’-]|\\. ?)\\p{L}[${LETTER}]*)*\\.?$`, "u")
// Keyboard mashes and placeholders people type to get past a form.
const FAKE_NAMES = new Set(
  "test tester testing asdf asdfg asdfgh qwerty qwert abc abcd abcde xyz xxx aaa name myname yourname fullname full name first last firstname lastname user username admin none null na n a nil unknown anonymous anon sample demo dummy fake no name".split(" "),
)

// ---------- Phone (Indian mobile, the +91 prefix is fixed) ----------
const SEQUENCES = "01234567890123456789 98765432109876543210"

// ---------- Email ----------
const LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/
const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/
const TLD = /^(?:[A-Za-z]{2,24}|xn--[A-Za-z0-9-]{2,59})$/
/** Reserved for documentation and testing (RFC 2606 / 6761): they never belong to a real person. */
const RESERVED = /(^|\.)(example\.(com|net|org)|test|invalid|localhost|local|example)$/i
/** Throwaway inboxes: a lead from one of these can never be called back by email. */
const DISPOSABLE = new Set(
  `mailinator.com guerrillamail.com guerrillamail.net guerrillamail.org guerrillamail.biz guerrillamail.info guerrillamailblock.com grr.la sharklasers.com spam4.me pokemail.net
  10minutemail.com 10minutemail.net 10minutemail.co.uk 20minutemail.com temp-mail.org temp-mail.io tempmail.com tempmail.net tempmailo.com tempmail.dev tempmailaddress.com tmpmail.org tmpmail.net tempr.email tempail.com
  yopmail.com yopmail.fr yopmail.net trashmail.com trashmail.de trashmail.net getnada.com nada.email dispostable.com maildrop.cc throwawaymail.com fakeinbox.com mintemail.com emailondeck.com
  moakt.com mohmal.com burnermail.io spamgourmet.com mailnesia.com mytemp.email inboxkitten.com 1secmail.com 1secmail.net 1secmail.org mailcatch.com discard.email mail.tm mailpoof.com
  getairmail.com emailfake.com fakemail.net crazymailing.com mailsac.com harakirimail.com spambox.us jetable.org mvrht.com dropmail.me tempinbox.com mailforspam.com wegwerfmail.de einrot.com
  33mail.com anonaddy.me trbvm.com byom.de linshiyouxiang.net mailtemp.net instaddr.com spamdecoy.net mailexpire.com tempomail.fr`.split(/\s+/),
)
/** Big providers, for catching typos such as gmial.com. Real lookalike providers are listed so they are never "corrected". */
const POPULAR = ["gmail.com", "yahoo.com", "yahoo.co.in", "hotmail.com", "outlook.com", "icloud.com", "rediffmail.com", "ymail.com", "protonmail.com"]
const REAL_LOOKALIKES = new Set(["email.com", "mail.com", "gmx.com", "yahoo.co.id", "yahoo.co.uk", "yahoo.co.jp", "hotmail.co.uk", "hotmail.co.in", "outlook.in", "hotmail.fr", "hotmail.de", "hotmail.it", "hotmail.es"])
/** TLDs that do not exist and are almost always a mistyped ".com". */
const TLD_TYPOS = new Set(["con", "cmo", "ocm", "comm", "vom", "xom", "coom", "cpm", "copm", "comn"])

/** Levenshtein distance with adjacent swaps, capped at 3 (we only care about 0 to 2). */
function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 3
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1)
      d[i]![j] = v
    }
  return d[a.length]![b.length]!
}

/** A likely intended address when the domain looks like a typo of a big provider, else "". */
export function suggestEmail(email: string) {
  const at = email.lastIndexOf("@")
  if (at < 1) return ""
  const local = email.slice(0, at)
  const domain = email.slice(at + 1).toLowerCase()
  if (POPULAR.includes(domain) || REAL_LOOKALIKES.has(domain)) return ""
  const close = POPULAR.find((p) => distance(domain, p) === 1)
  if (close) return `${local}@${close}`
  const dot = domain.lastIndexOf(".")
  if (TLD_TYPOS.has(domain.slice(dot + 1))) return `${local}@${domain.slice(0, dot)}.com`
  return ""
}

/** The domain part, lower-cased, or "" when there is none. */
export const emailDomain = (email: string) => email.slice(email.lastIndexOf("@") + 1).toLowerCase()

/** Each rule returns an error message, or "" when the value is fine. */
export const RULES: Record<Field, (value: string) => string> = {
  name: (raw) => {
    const v = raw.normalize("NFC").trim().replace(/\s+/g, " ")
    if (!v) return "Please enter your name."
    if (v.length > LIMITS.name) return `Name can be at most ${LIMITS.name} characters.`
    if (/[0-9\p{N}]/u.test(v)) return "Name cannot have numbers."
    if (!NAME.test(v)) return "Use letters only, with a single space, hyphen, apostrophe or dot between parts."
    const letters = v.replace(/[^\p{L}]/gu, "")
    if (letters.length < 2) return "Please enter your full name."
    if (v.split(" ").length > 6) return "Name has too many words."
    const lower = v.toLowerCase().replace(/[.'’-]/g, "")
    if (FAKE_NAMES.has(lower) || /^(.)\1+$/u.test(letters.toLowerCase()) || /(\p{L})\1{3,}/iu.test(v)) return "Please enter your real name."
    return ""
  },
  phone: (v) => {
    if (!v) return "Please enter your mobile number."
    if (!/^\d+$/.test(v)) return "Mobile number can have digits only."
    if (v.length !== 10) return "Enter all 10 digits of your mobile number."
    if (!/^[6-9]/.test(v)) return "Indian mobile numbers start with 6, 7, 8 or 9."
    if (new Set(v).size <= 2 || /(\d)\1{6}/.test(v) || SEQUENCES.includes(v)) return "Please enter your real mobile number."
    return ""
  },
  email: (raw) => {
    const v = raw.trim()
    if (!v) return "Please enter your email address."
    if (/\s/.test(v)) return "Email cannot have spaces."
    const at = v.lastIndexOf("@")
    if (at < 1 || v.indexOf("@") !== at) return "Enter a valid email like name@gmail.com."
    const local = v.slice(0, at)
    const labels = v.slice(at + 1).split(".")
    const ok =
      v.length <= LIMITS.email &&
      local.length <= 64 &&
      LOCAL.test(local) &&
      labels.length >= 2 &&
      labels.every((l) => LABEL.test(l)) &&
      TLD.test(labels[labels.length - 1]!)
    if (!ok) return "Enter a valid email like name@gmail.com."
    const domain = emailDomain(v)
    if (RESERVED.test(domain)) return "Please use your own email address, not an example one."
    if (DISPOSABLE.has(domain) || [...DISPOSABLE].some((d) => domain.endsWith(`.${d}`))) return "Temporary email addresses are not accepted. Please use your regular email."
    const suggestion = suggestEmail(v)
    if (suggestion) return `Did you mean ${suggestion}?`
    return ""
  },
  topic: (v) => (!v ? "Please choose one option." : TOPICS.includes(v) ? "" : "Please choose one of the options."),
  message: (raw) => {
    const v = raw.trim()
    if (!v) return "Please write your message. Blank spaces are not accepted."
    if (v.length < 10) return "Please write at least 10 characters."
    if (v.length > LIMITS.message) return `Message can be at most ${LIMITS.message} characters.`
    if (v.replace(/[^\p{L}]/gu, "").length < 5) return "Please describe your question in words."
    if (new Set(v.toLowerCase().replace(/\s/g, "")).size < 4 || /(.)\1{9,}/u.test(v)) return "Please write a real message."
    if (/(https?:\/\/|www\.)/i.test(v) || /<[a-z!/][^>]*>/i.test(v)) return "Links and code are not allowed. Please describe your question in words."
    return ""
  },
}

/** Strips characters a field never accepts, while typing or pasting. */
export const CLEAN: Partial<Record<Field, (value: string) => string>> = {
  name: (v) =>
    v
      .normalize("NFC")
      // eslint-disable-next-line no-misleading-character-class -- the zero-width joiners are wanted on their own (Indic scripts)
      .replace(new RegExp(`[^${LETTER} .'’-]`, "gu"), "")
      .replace(/^[\s.'’-]+/, "")
      .replace(/\s{2,}/g, " ")
      .replace(/([.'’-])\1+/g, "$1")
      .slice(0, LIMITS.name),
  phone: (v) => {
    let digits = v.replace(/\D/g, "")
    // Pasted "+91 98765 43210" or "098765 43210": drop the country code or leading zero.
    if (digits.length > 10 && digits.startsWith("91")) digits = digits.slice(2)
    if (digits.length > 10 && digits.startsWith("0")) digits = digits.slice(1)
    return digits.slice(0, 10)
  },
  email: (v) => v.replace(/\s/g, "").slice(0, LIMITS.email),
  // Control characters (except new lines and tabs) never belong in a message.
  // eslint-disable-next-line no-control-regex -- matching control characters is the point
  message: (v) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/^\s+/, "").slice(0, LIMITS.message),
}

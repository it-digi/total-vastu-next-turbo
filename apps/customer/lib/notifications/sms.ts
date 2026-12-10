import "server-only"
import { log } from "../logger"
import { stubServices } from "../app-env"

export interface SmsProvider {
  name: string
  /** Send one text. Throw on failure so the delivery is retried with backoff. */
  send(to: string, text: string): Promise<void>
}

/** Dev provider: logs instead of sending. Used in development and staging (stubbed services). */
const stubSms: SmsProvider = {
  name: "stub",
  async send(to, text) {
    log.info("sms.stub", text, { to: `${to.slice(0, 5)}*****` })
  },
}

export function getSmsProvider(): SmsProvider {
  // Development and staging log instead of sending; production must configure a provider.
  if (stubServices) return stubSms
  const configured = process.env.SMS_PROVIDER
  if (!configured || configured === "stub") throw new Error("sms_not_configured")
  // MSG91 / Twilio adapters plug in here (India needs a DLT-registered sender + templates).
  throw new Error("sms_not_configured")
}

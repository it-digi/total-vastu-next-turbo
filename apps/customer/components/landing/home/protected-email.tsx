"use client"

import { useSyncExternalStore } from "react"

// Kept in parts so the address never appears in the page HTML or as one string: bots that scrape pages for
// addresses to spam find nothing, while visitors get a normal, clickable link once the page has loaded.
const PARTS = ["contact", "totalvastu", "com"] as const

const subscribe = () => () => {}

/** The support email as a mailto link, assembled in the browser only. */
export function ProtectedEmail({ className, icon = true }: { className?: string; icon?: boolean }) {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false)
  const address = inBrowser ? `${PARTS[0]}@${PARTS[1]}.${PARTS[2]}` : null
  return (
    <a className={className} href={address ? `mailto:${address}` : "#contact"} translate="no">
      {icon && <i className="ph ph-envelope-simple" aria-hidden="true"></i>}
      {address ?? `${PARTS[0]} [at] ${PARTS[1]}.${PARTS[2]}`}
    </a>
  )
}

import Link from "next/link"

export function Logo() {
  return (
    <Link href="/" aria-label="Total Vastu home" className="inline-flex">
      <img alt="Total Vastu" src="/landing/logo.png" className="ml-1 h-11 w-[140px]" />
    </Link>
  )
}

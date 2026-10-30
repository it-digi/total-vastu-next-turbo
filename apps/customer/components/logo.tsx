import Link from "next/link"

export function Logo() {
  return (
    <Link href="/" aria-label="Total Vastu home" className="inline-flex">
      <span className="relative inline-block h-[35.481px] w-[148px]">
        <img
          alt=""
          src="/landing/logo-mark.svg"
          className="absolute left-0 top-0 h-[35.481px] w-[36.15px]"
        />
        <img
          alt=""
          src="/landing/logo-wordmark-1.svg"
          className="absolute left-[43.72px] top-[13.74px] h-[9.701px] w-[50.633px]"
        />
        <img
          alt=""
          src="/landing/logo-wordmark-2.svg"
          className="absolute left-[96.41px] top-[13.74px] h-[9.702px] w-[51.586px]"
        />
      </span>
    </Link>
  )
}

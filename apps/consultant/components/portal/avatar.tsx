import { initials } from "../../lib/format"

export function Avatar({ name, src, size = 40 }: { name: string; src?: string | null; size?: number }) {
  const style = { width: size, height: size }
  return src ? (
    <img alt="" src={src} style={style} className="shrink-0 rounded-full object-cover" />
  ) : (
    <span
      aria-hidden
      style={{ ...style, fontSize: size * 0.36 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-orange-100 font-semibold text-orange-700"
    >
      {initials(name)}
    </span>
  )
}

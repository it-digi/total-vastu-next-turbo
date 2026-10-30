import type { Consultant } from "../../lib/data"

const initials = (name: string) =>
  name
    .replace(/^(Dr\.|Acharya|Pandit)\s+/, "")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)

export function ConsultantAvatar({
  consultant,
  className,
}: {
  consultant: Consultant
  className: string
}) {
  return consultant.photo ? (
    <img alt={consultant.name} src={consultant.photo} className={`${className} object-cover`} />
  ) : (
    <span
      aria-label={consultant.name}
      className={`${className} flex items-center justify-center bg-gradient-to-br from-orange-100 to-amber-200 font-semibold text-orange-700`}
    >
      {initials(consultant.name)}
    </span>
  )
}

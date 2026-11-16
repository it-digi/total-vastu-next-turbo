import Link from "next/link"
import { notFound } from "next/navigation"
import { BadgeCheck, Star } from "lucide-react"
import { Avatar } from "../../../components/portal/avatar"
import { requireConsultant } from "../../../lib/auth/consultant"
import { inr } from "../../../lib/format"
import { getProfile } from "../../../lib/queries/profile"
import { saveProfile } from "./actions"

export const dynamic = "force-dynamic"

const SECTIONS = [
  { id: "basic", label: "Basic Information" },
  { id: "details", label: "Consultation Details" },
  { id: "expertise", label: "Expertise & Experience" },
  { id: "visibility", label: "Profile Visibility" },
] as const

const input = "mt-1 w-full rounded-lg border border-[#ebe5df] bg-white px-3.5 py-2.5 text-[15px] outline-none focus:border-orange-600"
const save = "mt-6 h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-600/90"
const Chips = ({ items, tone }: { items: string[]; tone: string }) => (
  <div className="mt-2 flex flex-wrap gap-2">
    {items.length === 0 && <span className="text-sm text-slate-400">None yet</span>}
    {items.map((i) => (
      <span key={i} className={`rounded-full border px-4 py-1.5 text-sm ${tone}`}>{i}</span>
    ))}
  </div>
)

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ section?: string; saved?: string; error?: string }> }) {
  const me = await requireConsultant("/profile")
  const sp = await searchParams
  const section = SECTIONS.find((s) => s.id === sp.section)?.id ?? "basic"
  const p = await getProfile(me)
  if (!p) notFound()

  return (
    <>
      <h1 className="text-[32px] font-bold leading-10 tracking-tight">Profile</h1>
      <p className="mt-1 text-[15px] text-slate-500">Manage your public profile and consultation details.</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[260px_1fr]">
        <nav aria-label="Profile sections" className="h-fit rounded-2xl border border-[#ebe5df] bg-white p-3">
          {SECTIONS.map((s) => (
            <Link
              key={s.id}
              href={`/profile?section=${s.id}`}
              aria-current={s.id === section ? "page" : undefined}
              className={`block rounded-lg px-4 py-3 text-sm font-medium ${s.id === section ? "bg-orange-50 text-orange-600" : "text-slate-700 hover:bg-orange-50/50"}`}
            >
              {s.label}
            </Link>
          ))}
        </nav>

        <section className="rounded-2xl border border-[#ebe5df] bg-white p-7">
          <div className="flex items-center gap-5">
            <span className="rounded-full ring-2 ring-orange-400 ring-offset-2"><Avatar name={p.name} src={p.photoUrl} size={80} /></span>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-bold">{p.name}</h2>
                {p.isVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
                    <BadgeCheck className="size-3.5" aria-hidden /> Verified
                  </span>
                )}
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden />
                <b className="text-slate-900">{p.reviewCount ? p.rating.toFixed(1) : "—"}</b> ({p.consultationsCount} consultations)
              </p>
            </div>
          </div>

          {sp.saved && <p role="status" className="mt-5 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">Saved.</p>}
          {sp.error && <p role="alert" className="mt-5 rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-600">{sp.error}</p>}

          {section === "basic" && (
            <form action={saveProfile} className="mt-6">
              <input type="hidden" name="section" value="basic" />
              <label className="block text-sm font-medium">Bio
                <textarea name="about" defaultValue={p.about} rows={4} maxLength={1000} className={input} />
              </label>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                <label className="block text-sm font-medium">Languages
                  <input name="languages" defaultValue={p.languages.join(", ")} placeholder="English, Hindi, Punjabi" className={input} />
                  <Chips items={p.languages} tone="border-slate-200 bg-slate-50 text-slate-700" />
                </label>
                <label className="block text-sm font-medium">Specialization
                  <input name="expertise" defaultValue={p.expertise.join(", ")} placeholder="Residential Vastu, Industrial Vastu" className={input} />
                  <Chips items={p.expertise} tone="border-orange-200 bg-orange-50 text-orange-700" />
                </label>
              </div>
              <button type="submit" className={save}>Save changes</button>
            </form>
          )}

          {section === "details" && (
            <dl className="mt-6 grid gap-5 sm:grid-cols-2">
              <div><dt className="text-sm font-medium">Consultation fee (per session)</dt><dd className="mt-1 rounded-lg border border-[#ebe5df] bg-slate-50 px-3.5 py-2.5">{inr(p.feePaise)}</dd></div>
              <div><dt className="text-sm font-medium">Session length</dt><dd className="mt-1 rounded-lg border border-[#ebe5df] bg-slate-50 px-3.5 py-2.5">{p.durationMins} minutes</dd></div>
              <p className="text-sm text-slate-500 sm:col-span-2">Fee and session length are set by the Total Vastu team. Contact support to change them.</p>
            </dl>
          )}

          {section === "expertise" && (
            <form action={saveProfile} className="mt-6">
              <input type="hidden" name="section" value="expertise" />
              <label className="block max-w-xs text-sm font-medium">Years of experience
                <input name="years" type="number" min={0} max={70} defaultValue={p.yearsExperience} className={input} />
              </label>
              <label className="mt-5 block text-sm font-medium">Highlights (shown on your public card)
                <input name="highlights" defaultValue={p.highlights.join(", ")} placeholder="10+ Years Experience, Gemstone Specialist" className={input} />
                <Chips items={p.highlights} tone="border-slate-200 bg-slate-50 text-slate-700" />
              </label>
              <button type="submit" className={save}>Save changes</button>
            </form>
          )}

          {section === "visibility" && (
            <form action={saveProfile} className="mt-6">
              <input type="hidden" name="section" value="visibility" />
              <p className="text-sm text-slate-600">
                {p.isListed ? "Customers can find you and book sessions." : "You are hidden: customers can't find you or book new sessions. Existing bookings are unaffected."}
              </p>
              <input type="hidden" name="listed" value={p.isListed ? "0" : "1"} />
              <button type="submit" className={save}>{p.isListed ? "Hide my profile" : "Show my profile"}</button>
            </form>
          )}
        </section>
      </div>
    </>
  )
}

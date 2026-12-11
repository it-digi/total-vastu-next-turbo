import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Logo } from "../../components/logo"
import { ConsultantForm } from "../../components/consultant-form/consultant-form"
import { formKeyOk } from "../../lib/consultant-form"

// Unlisted: sent only to people joining as consultants. Kept out of search results and the sitemap.
export const metadata: Metadata = {
  title: "Consultant details",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
}

export default async function ConsultantFormPage({ searchParams }: { searchParams: Promise<{ key?: string | string[] }> }) {
  const { key } = await searchParams
  const given = Array.isArray(key) ? key[0] : key
  if (!formKeyOk(given)) notFound()

  return (
    <div className="min-h-screen bg-cream-soft font-inter text-slate-900">
      <header className="border-b border-cream-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4">
          <Logo />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8 lg:py-12">
        <h1 className="font-display text-3xl font-semibold text-slate-900 sm:text-4xl">Join Total Vastu as a consultant</h1>
        <p className="mt-3 text-[15px] leading-6 text-slate-600">
          Please share your details below. We use them to verify your identity and to pay your consultation fees into your
          bank account. All fields marked <span className="text-orange-600">*</span> are required.
        </p>
        <ConsultantForm formKey={given ?? ""} />
      </main>
    </div>
  )
}

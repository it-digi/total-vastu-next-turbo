import { PageShell } from "../../components/page-shell"
import { DeleteAccountForm } from "../../components/delete-account-form"
import { createClient } from "../../lib/supabase/server"

export const metadata = { title: "Account", robots: { index: false, follow: false } }

export default async function AccountPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = user ? await supabase.from("profiles").select("client_id").eq("id", user.id).maybeSingle() : { data: null }
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-[560px]">
        <h1 className="text-[32px] font-semibold leading-10 tracking-[-0.5px] text-slate-900">Account</h1>
        {profile?.client_id && (
          <p className="mt-2 text-sm text-slate-600">
            Client ID: <span className="font-semibold text-slate-900">TV-{profile.client_id}</span>
          </p>
        )}
        <section className="mt-8 rounded-2xl border border-red-100 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Delete account</h2>
          <p className="mt-2 text-sm text-slate-600">
            Your phone number, name, property details and uploaded files are erased and you are signed out for good.
            Invoices and payment records are kept as required for tax purposes. You can&apos;t delete while a report is
            being prepared or a consultation is upcoming.
          </p>
          <DeleteAccountForm />
        </section>
      </div>
    </PageShell>
  )
}

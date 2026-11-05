import { PageShell } from "../../components/page-shell"
import { DeleteAccountForm } from "../../components/delete-account-form"

export const metadata = { title: "Account" }

export default function AccountPage() {
  return (
    <PageShell>
      <div className="mx-auto w-full max-w-[560px]">
        <h1 className="text-[32px] font-semibold leading-10 tracking-[-0.5px] text-slate-900">Account</h1>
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

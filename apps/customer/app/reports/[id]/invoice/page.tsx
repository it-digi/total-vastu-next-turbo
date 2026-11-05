import { notFound } from "next/navigation"
import { PrintButton } from "../../../../components/print-button"
import { fmtShortDate } from "../../../../lib/format"
import { createClient } from "../../../../lib/supabase/server"
import { isUuid } from "../../../../lib/uuid"

const inr = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const metadata = { title: "Tax invoice", robots: { index: false } }

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) notFound()

  // RLS: only the buyer (or an admin) can read the row.
  const supabase = await createClient()
  const { data: inv } = await supabase
    .from("invoices")
    .select("invoice_no, buyer_name, buyer_phone, description, total_paise, taxable_paise, tax_rate_bp, tax_paise, issued_at, payments!inner(order_id)")
    .eq("payments.order_id", id)
    .maybeSingle()
  if (!inv) notFound()

  const seller = process.env.SELLER_NAME ?? "Total Vastu"
  const gstin = process.env.SELLER_GSTIN
  const address = process.env.SELLER_ADDRESS

  return (
    <main className="mx-auto my-8 w-full max-w-[720px] rounded-2xl border border-[#ebe5df] bg-white p-8 print:my-0 print:border-0 print:p-0">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Tax Invoice</h1>
          <p className="mt-1 text-sm text-slate-600">{inv.invoice_no}</p>
        </div>
        <div className="text-right text-sm text-slate-600">
          <p className="font-semibold text-slate-900">{seller}</p>
          {gstin && <p>GSTIN: {gstin}</p>}
          {address && <p className="whitespace-pre-line">{address}</p>}
        </div>
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-slate-500">Billed to</dt>
          <dd className="font-medium text-slate-900">{inv.buyer_name ?? "Customer"}</dd>
          {inv.buyer_phone && <dd className="text-slate-600">{inv.buyer_phone}</dd>}
        </div>
        <div className="text-right">
          <dt className="text-slate-500">Date</dt>
          <dd className="font-medium text-slate-900">{fmtShortDate(inv.issued_at)}</dd>
        </div>
      </dl>

      <table className="mt-8 w-full text-sm">
        <thead>
          <tr className="border-b border-[#ece6de] text-left text-slate-500">
            <th className="py-2 font-medium">Description</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-[#f1ece6]">
            <td className="py-3 text-slate-900">{inv.description}</td>
            <td className="py-3 text-right text-slate-900">{inr(inv.taxable_paise)}</td>
          </tr>
          <tr>
            <td className="py-2 text-slate-600">GST @ {(inv.tax_rate_bp / 100).toFixed(inv.tax_rate_bp % 100 ? 2 : 0)}% (included in price)</td>
            <td className="py-2 text-right text-slate-600">{inr(inv.tax_paise)}</td>
          </tr>
          <tr className="border-t border-[#ece6de]">
            <td className="py-3 font-semibold text-slate-900">Total paid</td>
            <td className="py-3 text-right font-semibold text-slate-900">{inr(inv.total_paise)}</td>
          </tr>
        </tbody>
      </table>

      <div className="mt-8 print:hidden">
        <PrintButton />
      </div>
    </main>
  )
}

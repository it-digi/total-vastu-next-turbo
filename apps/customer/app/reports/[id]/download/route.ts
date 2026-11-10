import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "../../../../lib/supabase/server"
import { log } from "../../../../lib/logger"
import { isUuid } from "../../../../lib/uuid"

/**
 * Short-lived signed link to the report PDF. Access is decided by Postgres RLS: only the owner of a
 * *delivered* report can read the row, and the storage policy re-checks the same row.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isUuid(id)) return new NextResponse("Not found", { status: 404 })

  const supabase = await createClient()
  const { data: report } = await supabase.from("reports").select("pdf_path, title").eq("order_id", id).maybeSingle()
  if (!report?.pdf_path) return new NextResponse("Not found", { status: 404 })

  const filename = `Vastu-Report-${report.title.replace(/[^\w-]+/g, "-")}.pdf`
  const download = request.nextUrl.searchParams.get("dl") === "1"
  const { data, error } = await supabase.storage
    .from("reports")
    .createSignedUrl(report.pdf_path, 60, download ? { download: filename } : undefined)
  if (error || !data) {
    log.error("reportDownload", "createSignedUrl failed", { orderId: id }, error)
    return new NextResponse("Not found", { status: 404 })
  }

  const res = NextResponse.redirect(data.signedUrl, 302)
  res.headers.set("Cache-Control", "private, no-store")
  return res
}

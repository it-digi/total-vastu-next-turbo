import { redirect } from "next/navigation"
import { UIButton } from "@repo/ui/ui-button"
import { signOut } from "../actions/auth"
import { getMe } from "../../lib/auth/consultant"
import { AuthShell } from "../../components/auth/auth-shell"

export default async function NoAccessPage() {
  if (await getMe()) redirect("/")
  return (
    <AuthShell>
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-xl font-medium text-[#09090b]">No consultant account</h1>
        <p className="text-[15px] leading-6 text-[#717889]">
          This phone number isn&apos;t linked to a consultant profile. Ask an admin to link it, then sign in again.
        </p>
      </div>
      <form action={signOut}>
        <UIButton type="submit" className="h-10 w-full rounded-[9px] bg-orange-600 text-[13px] font-bold text-white hover:bg-orange-600/90">
          Sign out
        </UIButton>
      </form>
    </AuthShell>
  )
}

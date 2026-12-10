import { redirect } from "next/navigation"
import { UIButton } from "@repo/ui/ui-button"
import { signOut } from "../actions/auth"
import { AuthShell } from "../../components/auth/auth-shell"
import { isAdmin } from "../../lib/auth/admin"

export default async function NoAccessPage() {
  if (await isAdmin()) redirect("/")
  return (
    <AuthShell>
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-xl font-medium text-[#09090b]">No admin account</h1>
        <p className="text-[15px] leading-6 text-[#717889]">
          This phone number isn&apos;t set up as an admin. Admin access is granted directly in the database (user_roles), then sign in again.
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

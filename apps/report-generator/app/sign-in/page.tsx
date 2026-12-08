import { Suspense } from "react"
import { AuthShell } from "../../components/auth/auth-shell"
import { EmailSignIn } from "../../components/auth/email-sign-in"

export default function SignInPage() {
  return (
    <AuthShell>
      <Suspense>
        <EmailSignIn />
      </Suspense>
    </AuthShell>
  )
}

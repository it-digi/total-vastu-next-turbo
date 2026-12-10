import { Suspense } from "react"
import { APP_ENV, DEV_OTP } from "../../lib/app-env"
import { AuthShell } from "../../components/auth/auth-shell"
import { PhoneSignIn } from "../../components/auth/phone-sign-in"

export default function SignInPage() {
  return (
    <AuthShell>
      <Suspense>
        <PhoneSignIn devOtp={DEV_OTP} env={APP_ENV} />
      </Suspense>
    </AuthShell>
  )
}

import { Suspense } from "react"
import { APP_ENV, DEV_OTP } from "../../../lib/app-env"
import { AuthShell } from "../../../components/auth/auth-shell"
import { PhoneVerification } from "../../../components/auth/phone-verification"

export default function VerifyPage() {
  return (
    <AuthShell>
      <Suspense>
        <PhoneVerification devOtp={DEV_OTP} env={APP_ENV} />
      </Suspense>
    </AuthShell>
  )
}

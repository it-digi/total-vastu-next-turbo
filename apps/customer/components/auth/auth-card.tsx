import type { ReactNode } from "react"
import { OrderShell } from "../order/order-shell"

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <OrderShell hideSignIn>
      <div className="flex min-h-[560px] items-center justify-center py-6 font-inter lg:min-h-[640px]">
        <div className="w-full max-w-[448px] rounded-[14px] border border-[#e2e2e4] bg-white p-6">
          <div className="flex flex-col gap-6">{children}</div>
        </div>
      </div>
    </OrderShell>
  )
}

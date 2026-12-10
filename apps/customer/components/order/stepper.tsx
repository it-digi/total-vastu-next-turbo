const STEPS = ["Property Type", "Property Details", "Floor Plan", "Compass", "Payment", "Report"]

function Connector({ done }: { done: boolean }) {
  if (done) return <span className="mt-[15px] h-0.5 w-20 shrink-0 bg-orange-600" aria-hidden />
  return (
    <span
      className="mt-[15.5px] flex h-[3px] w-20 shrink-0 gap-[3px] overflow-hidden"
      aria-hidden
    >
      {Array.from({ length: 14 }, (_, i) => (
        <img key={i} alt="" src="/order/dot.svg" className="size-[3px] shrink-0" />
      ))}
    </span>
  )
}

export function Stepper({ current }: { current: number }) {
  return (
    <ol
      aria-label="Progress"
      className="relative mx-auto hidden w-[720px] items-start justify-between py-6 font-inter lg:flex"
    >
      {STEPS.map((label, i) => {
        const n = i + 1
        const active = n === current
        const done = n < current
        return (
          <li key={label} className="contents">
            {i > 0 && <Connector done={n <= current} />}
            <div
              className="relative h-[58px] w-8 shrink-0"
              aria-current={active ? "step" : undefined}
            >
              {active && (
                <img alt="" src="/order/step-active.svg" className="absolute left-0 top-0 size-8" />
              )}
              {done && (
                <>
                  <img alt="" src="/order/step-done.svg" className="absolute left-0 top-0 size-8" />
                  <span className="absolute left-0 top-0 flex size-8 items-center justify-center pl-px">
                    <img alt="" src="/order/step-check.svg" className="size-6" />
                  </span>
                </>
              )}
              {!active && !done && (
                <>
                  <img alt="" src="/order/step-circle.svg" className="absolute left-0 top-0 size-8" />
                  <span className="absolute inset-x-0 top-[7.5px] text-center text-[13px] font-medium text-[#242e39]">
                    {String(n).padStart(2, "0")}
                  </span>
                </>
              )}
              <span
                className={`absolute left-1/2 top-[42px] -translate-x-1/2 whitespace-nowrap text-[13px] ${
                  active || done ? "font-bold text-orange-600" : "font-medium text-[#465668]"
                }`}
              >
                {label}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

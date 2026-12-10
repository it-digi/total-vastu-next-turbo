"use client"

import Image from "next/image"
import Link from "next/link"
import { useOrder } from "./order-context"

const PROPERTY_TYPES = [
  {
    id: "residential" as const,
    title: "Residential",
    description: "Home, Apartment, Villa etc.",
    image: "/order/residential.png",
  },
  {
    id: "industrial" as const,
    title: "Industrial",
    description: "Factory, Office, Warehouse etc.",
    image: "/order/industrial.png",
  },
]

export function PropertyTypeStep() {
  const { update } = useOrder()
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col lg:pb-16 lg:pt-2">
      <div className="mb-5 flex flex-col gap-1 lg:mb-10 lg:gap-2.5">
        <h1 className="text-2xl font-semibold leading-[30px] text-slate-900 lg:text-4xl lg:leading-10 lg:tracking-[-0.9px]">
          What would you like an analysis for?
        </h1>
        <p className="text-sm leading-5 text-slate-500 lg:text-base lg:leading-6">
          Choose the type of property to get started.
        </p>
      </div>

      <ul className="flex flex-col gap-4 lg:flex-row lg:gap-6">
        {PROPERTY_TYPES.map((type) => (
          <li key={type.id} className="lg:flex-1">
            <Link
              href="/order/property-details"
              onClick={() => update({ propertyType: type.id })}
              className="group flex h-full flex-col justify-between gap-4 rounded-2xl border border-cream-line bg-white p-4 transition-shadow hover:shadow-md lg:p-[21px] lg:shadow-[0_1px_1px_rgba(0,0,0,0.05)]"
            >
              <div className="flex flex-col gap-4 lg:gap-1.5">
                <div className="relative h-44 overflow-hidden rounded-xl bg-slate-100">
                  <Image
                    src={type.image}
                    alt={`${type.title} property`}
                    fill
                    sizes="(min-width: 1024px) 336px, 100vw"
                    className="object-cover"
                  />
                </div>
                <div className="flex items-center justify-between lg:block lg:pt-3.5">
                  <div className="flex flex-col gap-0.5 lg:gap-1.5">
                    <h2 className="text-lg font-semibold leading-7 text-slate-900 lg:text-xl">
                      {type.title}
                    </h2>
                    <p className="text-sm leading-5 text-slate-500">{type.description}</p>
                  </div>
                  <ArrowButton className="lg:hidden" />
                </div>
              </div>
              <div className="hidden justify-end pt-10 lg:flex">
                <ArrowButton />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ArrowButton({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-slate-900 p-3 lg:size-10 lg:p-0 lg:shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-2px_rgba(0,0,0,0.1)] ${className}`}
    >
      <img alt="" src="/order/arrow-right.svg" className="size-4" />
    </span>
  )
}

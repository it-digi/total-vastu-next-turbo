// View-model types + pure helpers shared by pages. Data itself comes from Supabase (see lib/queries).

export const TIMEZONE = "Asia/Kolkata"

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`
export const inrFromPaise = (paise: number) => inr(Math.round(paise) / 100)

import type { Enums } from "@repo/db"

export type PropertyType = Enums<"property_type">

export const CITY_STATE: Record<string, string> = {
  Mohali: "Punjab",
  Chandigarh: "Chandigarh",
  Panchkula: "Haryana",
  Delhi: "Delhi",
  Mumbai: "Maharashtra",
  Bengaluru: "Karnataka",
}
export const CITIES = Object.keys(CITY_STATE)
export const DEFAULT_CITY = "Mohali"

export const PROPERTY_PHOTO: Record<PropertyType, { image: string; listImage: string }> = {
  residential: { image: "/photos/apartment.jpg", listImage: "/photos/report-apartment.png" },
  industrial: { image: "/photos/office.png", listImage: "/photos/report-office.png" },
  commercial: { image: "/photos/office.png", listImage: "/photos/report-office.png" },
}

export type Report = {
  id: string // order id
  orderNumber: string
  title: string
  location: string
  propertyType: PropertyType
  status: "completed" | "in-progress"
  note: string
  image: string
  listImage: string
  deliveredAt: string | null
  canAddCompass: boolean
  canAddLocation: boolean
}

export type Consultant = {
  id: string // slug (used in URLs)
  uuid: string // database id (used for RPCs)
  name: string
  rating: number
  reviews: number
  highlights: string[]
  categories: ("Residential" | "Industrial" | "Commercial")[]
  tags: string[]
  expertise: string[]
  about: string
  yearsExperience: string
  consultations: string
  fee: number // rupees
  durationMins: number
  timezone: string
  photo?: string
  listPhoto?: string
}

export function compactCount(n: number) {
  if (n < 1000) return `${n}`
  const k = Math.floor(n / 100) / 10
  return `${Number.isInteger(k) ? k : k.toFixed(1)}K+`
}

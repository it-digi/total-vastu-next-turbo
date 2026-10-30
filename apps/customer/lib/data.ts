export type Report = {
  id: string
  title: string
  location: string
  status: "completed" | "in-progress"
  note: string
  image: string
  listImage: string
}

export const REPORTS: Report[] = [
  {
    id: "3bhk-apartment",
    title: "3 BHK Apartment",
    location: "Mohali, Punjab",
    status: "completed",
    note: "Delivered 12 Jan 2025",
    image: "/photos/apartment.jpg",
    listImage: "/photos/report-apartment.png",
  },
  {
    id: "office-space",
    title: "Office Space",
    location: "Mumbai, Maharashtra",
    status: "in-progress",
    note: "Expected by 15 Jan 2025",
    image: "/photos/office.png",
    listImage: "/photos/report-office.png",
  },
  {
    id: "villa",
    title: "Villa",
    location: "Hyderabad, TS",
    status: "completed",
    note: "Delivered on 30 Dec 2024",
    image: "/photos/villa.jpg",
    listImage: "/photos/report-villa.png",
  },
]

export function getReport(id: string) {
  return REPORTS.find((r) => r.id === id)
}

export type Consultant = {
  id: string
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
  fee: number
  durationMins: number
  photo?: string
  listPhoto?: string
}

export const CONSULTANTS: Consultant[] = [
  {
    id: "meera-sharma",
    name: "Dr. Meera Sharma",
    rating: 4.9,
    reviews: 320,
    highlights: ["10+ Years Experience", "Gemstone & Energy Specialist"],
    categories: ["Residential", "Commercial"],
    tags: ["Residential", "Commercial"],
    expertise: ["Home", "Apartment", "Office", "Plots", "Interiors", "Remedies"],
    about:
      "Specialist in residential and commercial Vastu with practical and modern solutions. Expert in energy harmonization and architectural alignment without structural demolition.",
    yearsExperience: "10+",
    consultations: "2K+",
    fee: 1500,
    durationMins: 60,
    photo: "/photos/consultant-meera.jpg",
    listPhoto: "/photos/consultant-meera-list.png",
  },
  {
    id: "rohit-verma",
    name: "Acharya Rohit Verma",
    rating: 4.7,
    reviews: 190,
    highlights: ["12+ Years Experience", "Industrial Vastu Specialist"],
    categories: ["Industrial"],
    tags: ["Remedies"],
    expertise: ["Factory", "Warehouse", "Plots", "Remedies"],
    about: "Industrial Vastu specialist focused on factory layouts, plot alignment and non-demolition remedies.",
    yearsExperience: "12+",
    consultations: "1.5K+",
    fee: 1500,
    durationMins: 60,
    photo: "/photos/consultant-rohit.png",
    listPhoto: "/photos/consultant-rohit.png",
  },
  {
    id: "sk-iyer",
    name: "Pandit S.K. Iyer",
    rating: 4.8,
    reviews: 215,
    highlights: ["15+ Years Experience", "Vedic Temple & Plot Architecture"],
    categories: ["Residential", "Commercial"],
    tags: [],
    expertise: ["Temples", "Plots", "Home", "Remedies"],
    about: "Vedic temple and plot architecture specialist with deep experience in traditional Vastu Shastra.",
    yearsExperience: "15+",
    consultations: "3K+",
    fee: 1500,
    durationMins: 60,
    photo: "/photos/consultant-iyer.png",
    listPhoto: "/photos/consultant-iyer.png",
  },
]

export function getConsultant(id: string) {
  return CONSULTANTS.find((c) => c.id === id)
}

export const REPORT_PRICE = 2999

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`

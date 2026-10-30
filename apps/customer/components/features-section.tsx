"use client"

import { UIContainer } from "@repo/ui/ui-container"
import { UICard, UICardHeader, UICardTitle, UICardDescription, UICardContent } from "@repo/ui/ui-card"

const features = [
  {
    icon: "🏡",
    title: "Residential Vastu",
    description: "Comprehensive Vastu analysis for homes and apartments to ensure harmony and prosperity.",
  },
  {
    icon: "🏢",
    title: "Commercial Vastu",
    description: "Expert guidance for offices, shops, and commercial spaces to boost business success.",
  },
  {
    icon: "📐",
    title: "Floor Plan Analysis",
    description: "Detailed evaluation of your floor plan with specific recommendations for improvements.",
  },
  {
    icon: "💬",
    title: "Expert Consultation",
    description: "One-on-one consultation with certified Vastu experts to address your specific concerns.",
  },
  {
    icon: "📊",
    title: "Detailed Reports",
    description: "Receive comprehensive reports with actionable insights and remedies.",
  },
  {
    icon: "🔄",
    title: "Follow-up Support",
    description: "Free follow-up questions and ongoing support to ensure successful implementation.",
  },
]

export function FeaturesSection() {
  return (
    <section className="py-16 md:py-24 bg-white dark:bg-gray-800">
      <UIContainer maxWidth="xl">
        {/* Section Header */}
        <div className="text-center space-y-4 mb-12 md:mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white">
            Our Services
          </h2>
          <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
            Comprehensive Vastu solutions tailored to your needs
          </p>
        </div>

        {/* Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
          {features.map((feature, index) => (
            <UICard
              key={index}
              className="hover:shadow-lg transition-shadow duration-300"
            >
              <UICardHeader>
                <div className="text-4xl mb-4">{feature.icon}</div>
                <UICardTitle className="text-xl">{feature.title}</UICardTitle>
                <UICardDescription className="text-base">
                  {feature.description}
                </UICardDescription>
              </UICardHeader>
            </UICard>
          ))}
        </div>
      </UIContainer>
    </section>
  )
}

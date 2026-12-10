"use client"

import { UIContainer } from "@repo/ui/ui-container"
import { UICard, UICardHeader, UICardTitle, UICardDescription } from "@repo/ui/ui-card"
import { UIBadge } from "@repo/ui/ui-badge"

const steps = [
  {
    step: "1",
    title: "Choose Service",
    description: "Select the type of Vastu consultation you need - residential, commercial, or ask a question.",
  },
  {
    step: "2",
    title: "Provide Details",
    description: "Share your property details and upload floor plans for accurate analysis.",
  },
  {
    step: "3",
    title: "Expert Analysis",
    description: "Our certified Vastu consultants analyze your space using ancient principles.",
  },
  {
    step: "4",
    title: "Get Your Report",
    description: "Receive a detailed report with personalized recommendations and remedies.",
  },
]

export function HowItWorksSection() {
  return (
    <section className="py-16 md:py-24 bg-gray-50 dark:bg-gray-900">
      <UIContainer maxWidth="xl">
        {/* Section Header */}
        <div className="text-center space-y-4 mb-12 md:mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white">
            How It Works
          </h2>
          <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
            Get your Vastu consultation in four simple steps
          </p>
        </div>

        {/* Steps Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
          {steps.map((step, index) => (
            <div key={index} className="relative">
              <UICard className="h-full">
                <UICardHeader className="space-y-4">
                  <UIBadge
                    variant="default"
                    className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold"
                  >
                    {step.step}
                  </UIBadge>
                  <UICardTitle className="text-xl">{step.title}</UICardTitle>
                  <UICardDescription className="text-base">
                    {step.description}
                  </UICardDescription>
                </UICardHeader>
              </UICard>
              {/* Arrow for desktop */}
              {index < steps.length - 1 && (
                <div className="hidden lg:block absolute top-1/2 -right-4 transform -translate-y-1/2 text-2xl text-gray-400">
                  →
                </div>
              )}
            </div>
          ))}
        </div>
      </UIContainer>
    </section>
  )
}

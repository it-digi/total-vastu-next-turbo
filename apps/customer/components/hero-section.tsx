"use client"

import { UIButton } from "@repo/ui/ui-button"
import { UIContainer } from "@repo/ui/ui-container"
import { UIBadge } from "@repo/ui/ui-badge"

export function HeroSection() {
  return (
    <section className="relative min-h-screen flex items-center justify-center bg-gradient-to-b from-blue-50 to-white dark:from-gray-900 dark:to-gray-800">
      <UIContainer maxWidth="xl">
        <div className="text-center space-y-8 py-12 md:py-20">
          {/* Badge */}
          <div className="flex justify-center">
            <UIBadge variant="secondary" className="text-sm px-4 py-2">
              🏠 Transform Your Space with Ancient Wisdom
            </UIBadge>
          </div>

          {/* Heading */}
          <div className="space-y-4">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-gray-900 dark:text-white">
              Welcome to{" "}
              <span className="bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Total Vastu
              </span>
            </h1>
            <p className="text-lg md:text-xl lg:text-2xl text-gray-600 dark:text-gray-300 max-w-3xl mx-auto">
              Get expert Vastu consultation for your home, office, or commercial space.
              Balance your environment and unlock prosperity.
            </p>
          </div>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center pt-4">
            <UIButton size="lg" className="w-full sm:w-auto text-base px-8 py-6">
              Get Vastu Report
            </UIButton>
            <UIButton
              size="lg"
              variant="outline"
              className="w-full sm:w-auto text-base px-8 py-6"
            >
              Ask a Question
            </UIButton>
          </div>

          {/* Trust Indicators */}
          <div className="pt-12 flex flex-col sm:flex-row gap-8 justify-center items-center text-sm text-gray-600 dark:text-gray-400">
            <div className="flex items-center gap-2">
              <span className="text-2xl">✓</span>
              <span>Certified Consultants</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-2xl">✓</span>
              <span>1000+ Happy Clients</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-2xl">✓</span>
              <span>24/7 Support</span>
            </div>
          </div>
        </div>
      </UIContainer>
    </section>
  )
}

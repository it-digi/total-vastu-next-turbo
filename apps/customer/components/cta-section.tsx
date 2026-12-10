"use client"

import { UIButton } from "@repo/ui/ui-button"
import { UIContainer } from "@repo/ui/ui-container"
import { UICard, UICardContent } from "@repo/ui/ui-card"

export function CTASection() {
  return (
    <section className="py-16 md:py-24 bg-white dark:bg-gray-800">
      <UIContainer maxWidth="lg">
        <UICard className="bg-gradient-to-r from-blue-600 to-purple-600 border-0">
          <UICardContent className="p-8 md:p-12">
            <div className="text-center space-y-6 text-white">
              <h2 className="text-3xl md:text-4xl font-bold">
                Ready to Transform Your Space?
              </h2>
              <p className="text-lg md:text-xl opacity-90 max-w-2xl mx-auto">
                Start your Vastu journey today and bring harmony, prosperity, and positive energy to your life.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center items-center pt-4">
                <UIButton
                  size="lg"
                  variant="secondary"
                  className="w-full sm:w-auto text-base px-8 py-6"
                >
                  Get Started Now
                </UIButton>
                <UIButton
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto text-base px-8 py-6 bg-white/10 text-white border-white hover:bg-white hover:text-purple-600"
                >
                  Talk to Expert
                </UIButton>
              </div>
            </div>
          </UICardContent>
        </UICard>
      </UIContainer>
    </section>
  )
}

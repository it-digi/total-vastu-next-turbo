import { test as base, expect } from "./index"
import { createCoupon, removeCoupon, type CouponSpec } from "../support/edge"

type EdgeFixtures = {
  /** a coupon only this test knows; deleted afterwards */
  coupon: (spec?: CouponSpec) => Promise<string>
}

export const test = base.extend<EdgeFixtures>({
  coupon: async ({}, use) => { // eslint-disable-line no-empty-pattern
    const made: string[] = []
    await use(async (spec) => {
      const code = await createCoupon(spec)
      made.push(code)
      return code
    })
    await Promise.all(made.map(removeCoupon))
  },
})

export { expect }

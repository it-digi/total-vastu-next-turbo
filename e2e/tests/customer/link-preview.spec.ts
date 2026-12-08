import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"
import { linkPreview } from "../../support/preview"

for (const path of ["/", "/consultants"]) {
  test(`a shared customer link to ${path} has a title, description and large image`, async ({ request }) => {
    const preview = await linkPreview(request, URLS.customer, path)
    expect(preview).toMatchObject({ siteName: "Total Vastu", card: "summary_large_image", size: ["1200", "630"], image: { status: 200, type: "image/png" } })
    expect(preview.title).toContain("Total Vastu")
    expect(preview.description).toBeTruthy()
    expect(preview.image.bytes).toBeLessThan(300_000) // chat apps skip heavy images
  })
}

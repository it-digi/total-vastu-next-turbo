import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"
import { linkPreview } from "../../support/preview"

// Every link crawler is signed out and lands on sign-in: the preview must work there.
test("a shared consultant link shows the app's preview", async ({ request }) => {
  const preview = await linkPreview(request, URLS.consultant, "/")
  expect(preview).toMatchObject({
    title: "Total Vastu Consultant",
    siteName: "Total Vastu",
    card: "summary_large_image",
    size: ["1200", "630"],
    image: { status: 200, type: "image/png" },
  })
  expect(preview.description).toBeTruthy()
  expect(preview.image.bytes).toBeLessThan(300_000)
})

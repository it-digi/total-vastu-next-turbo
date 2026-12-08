import { expect, test } from "../../fixtures"
import { URLS } from "../../support/env"
import { linkPreview } from "../../support/preview"

// A task link sends a signed-out visitor (and every link crawler) to sign-in: the preview must work there, without task data.
test("a shared task link shows the app's preview, not the task", async ({ request }) => {
  const preview = await linkPreview(request, URLS.generator, "/tasks/00000000-0000-4000-8000-000000000001")
  expect(preview).toMatchObject({
    title: "Total Vastu Report Generator",
    siteName: "Total Vastu",
    card: "summary_large_image",
    size: ["1200", "630"],
    image: { status: 200, type: "image/png" },
  })
  expect(preview.description).toBeTruthy()
  expect(preview.image.bytes).toBeLessThan(300_000)
})

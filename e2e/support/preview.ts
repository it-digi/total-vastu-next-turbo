import { expect, type APIRequestContext } from "@playwright/test"

/** What a chat app does with a shared link: fetch the page with no cookies, read its meta tags, then fetch the image. */
export async function linkPreview(request: APIRequestContext, base: string, path: string) {
  const page = await request.get(`${base}${path}`)
  expect(page.ok()).toBe(true)
  const html = await page.text()
  const meta = (key: string) => new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(html)?.[1]

  const image = new URL(meta("og:image") ?? "missing:og-image")
  const file = await request.get(`${base}${image.pathname}${image.search}`, { maxRedirects: 0 })
  return {
    title: meta("og:title"),
    description: meta("og:description"),
    siteName: meta("og:site_name"),
    card: meta("twitter:card"),
    size: [meta("og:image:width"), meta("og:image:height")],
    image: { status: file.status(), type: file.headers()["content-type"], bytes: (await file.body()).length },
  }
}

import type { Locator, Page } from "@playwright/test"

export type Box = { x: number; y: number; width: number; height: number }

/** The plan editor's pannable stage: zoom controls and the geometry of what is drawn on it. */
export class EditorStagePage {
  readonly stage: Locator
  readonly image: Locator
  readonly chakra: Locator
  readonly zoomIn: Locator
  readonly zoomOut: Locator
  readonly zoomLevel: Locator

  constructor(readonly page: Page) {
    this.stage = page.locator("div.cursor-crosshair")
    this.image = this.stage.getByAltText("Floor plan")
    this.chakra = this.stage.locator("g.chakra-overlay")
    this.zoomIn = this.stage.getByRole("button", { name: "+", exact: true })
    this.zoomOut = this.stage.getByRole("button", { name: "-", exact: true })
    this.zoomLevel = this.stage.getByText(/^\d+%$/)
  }

  async percent() {
    return Number((await this.zoomLevel.textContent())!.replace("%", ""))
  }

  async box(locator: Locator): Promise<Box> {
    return (await locator.boundingBox())!
  }

  /** Painted extent of the whole chakra (the SVG group's bounding client rect, not the clipped viewport). */
  async chakraBox(): Promise<Box> {
    return this.chakra.evaluate((g) => {
      const r = (g as unknown as SVGGraphicsElement).getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    })
  }

  async stageBox(): Promise<Box> {
    return this.box(this.stage)
  }
}

/** True when `inner` lies fully inside `outer` (a pixel of tolerance for rounding). */
export const isInside = (inner: Box, outer: Box, tolerance = 1) =>
  inner.x >= outer.x - tolerance &&
  inner.y >= outer.y - tolerance &&
  inner.x + inner.width <= outer.x + outer.width + tolerance &&
  inner.y + inner.height <= outer.y + outer.height + tolerance

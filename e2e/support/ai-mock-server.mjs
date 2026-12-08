// Stand-in for the external AI services (compass reader, floor-plan centroid, maps coordinates) so tests are offline and deterministic.
// Started by Playwright's `webServer`; tests steer it through `support/ai.ts`.
//
//   POST /compass   answers by the uploaded FILE NAME, so a test picks the behaviour with the file it uploads:
//       compass-<deg>.png          -> { heading_deg }                 (cardinal omitted)
//       compass-<deg>-<CARD>.png   -> { heading_deg, cardinal }
//       compass-null.png -> 200 without a heading   compass-garbage.png -> 200, body is not JSON
//       compass-500.png  -> 500                      compass-422.png     -> 422
//   POST /centroid  answers by the mode set with POST /__control {"centroid": ...}:
//       ok | zero-size | empty-boundary | nan | 500 | garbage
//   POST /api/v1/extract-coordinates  always answers the same latitude/longitude
//   POST /resend/emails  the mail service: stores the email; a message containing "e2e-mail-down" gets a 500
//   GET /__emails -> every email accepted so far
//   GET /__calls -> { compass, centroid } call counters       POST /__reset -> counters 0, centroid "ok"
import http from "node:http"

const state = { compass: 0, centroid: 0, mode: "ok" }
const emails = []
const GOOD = {
  centroid: { x: 500, y: 400 },
  coordinate_system: { origin: "top_left", image_width: 1000, image_height: 800 },
  boundary: [[100, 100], [900, 100], [900, 700], [100, 700], [100, 100]],
}

http
  .createServer((req, res) => {
    const chunks = []
    req.on("data", (c) => chunks.push(c))
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("latin1")
      const json = (code, body) => {
        res.writeHead(code, { "content-type": "application/json" })
        res.end(JSON.stringify(body))
      }
      const text = (code, body) => res.writeHead(code).end(body)

      if (req.url === "/__health") return json(200, {})
      if (req.url === "/__calls") return json(200, { compass: state.compass, centroid: state.centroid })
      if (req.url === "/__emails") return json(200, emails)
      if (req.url === "/resend/emails") {
        if (raw.includes("e2e-mail-down")) return json(500, { message: "down" })
        emails.push(JSON.parse(Buffer.concat(chunks).toString("utf8")))
        return json(200, { id: `email-${emails.length}` })
      }
      if (req.url === "/__reset") {
        emails.length = 0
        Object.assign(state, { compass: 0, centroid: 0, mode: "ok" })
        return json(200, {})
      }
      if (req.url === "/__control") {
        state.mode = JSON.parse(raw).centroid ?? state.mode
        return json(200, {})
      }
      if (req.url === "/compass") {
        state.compass++
        const name = /filename="([^"]*)"/.exec(raw)?.[1] ?? ""
        if (name.includes("500")) return json(500, { error: "boom" })
        if (name.includes("422")) return json(422, { error: "no compass found" })
        if (name.includes("garbage")) return text(200, "<html>not json</html>")
        if (name.includes("null")) return json(200, { note: "no heading" })
        const m = /compass-(-?[\d.]+)(?:-([A-Za-z]+))?\./.exec(name)
        if (!m) return json(200, { heading_deg: 90, cardinal: "E" })
        return json(200, { heading_deg: Number(m[1]), ...(m[2] ? { cardinal: m[2] } : {}) })
      }
      if (req.url === "/api/v1/extract-coordinates") return json(200, { success: true, latitude: 30.647995, longitude: 76.738643 })
      if (req.url === "/centroid") {
        state.centroid++
        switch (state.mode) {
          case "500": return json(500, { error: "down" })
          case "garbage": return text(200, "nope")
          case "zero-size": return json(200, { ...GOOD, coordinate_system: { image_width: 0, image_height: 0 } })
          case "empty-boundary": return json(200, { ...GOOD, boundary: [] })
          case "nan": return json(200, { ...GOOD, centroid: { x: null, y: null } })
          default: return json(200, GOOD)
        }
      }
      json(404, {})
    })
  })
  .listen(Number(process.env.PORT ?? 4010), "127.0.0.1")

import { parseCompassResponse } from '../order/upload-utils'

describe('parseCompassResponse', () => {
  it('reads heading_deg and an uppercase cardinal', () => {
    expect(parseCompassResponse({ heading_deg: 123.4, cardinal: ' se ' })).toEqual({ deg: 123.4, cardinal: 'SE' })
  })
  it('falls back to heading_rounded, and the cardinal is optional', () => {
    expect(parseCompassResponse({ heading_rounded: 90 })).toEqual({ deg: 90, cardinal: undefined })
  })
  it.each([[0], [360]])('accepts the range ends (%p)', (v) => {
    expect(parseCompassResponse({ heading_deg: v }).error).toBeUndefined()
  })
  it.each([[-1], [361], [NaN], [Infinity], ['90'], [null]])('rejects heading %p', (v) => {
    expect(parseCompassResponse({ heading_deg: v }).error).toBeTruthy()
  })
  it('rejects a response with no heading', () => {
    expect(parseCompassResponse({}).error).toBeTruthy()
  })
})

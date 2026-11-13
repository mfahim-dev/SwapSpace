import { describe, expect, it } from 'vitest'
import { clampCrop, initialCrop, sourceSquare, zoomTo } from './photoCrop'

// A 1200×800 landscape photo in a 256px frame: cover scale = 256/800 = 0.32.
const W = 1200
const H = 800
const F = 256

describe('photo crop maths', () => {
  it('starts centred, covering the frame', () => {
    const start = initialCrop(W, H, F)
    expect(start.x).toBeCloseTo((256 - 384) / 2)
    expect(start.y).toBeCloseTo(0)
    // The middle 800×800 square of the original.
    const square = sourceSquare(start, W, H, F)
    expect(square.sx).toBeCloseTo(200)
    expect(square.sy).toBeCloseTo(0)
    expect(square.size).toBeCloseTo(800)
  })

  it('never lets an empty edge into the frame', () => {
    expect(clampCrop({ zoom: 1, x: 50, y: 50 }, W, H, F)).toMatchObject({ x: 0, y: 0 })
    const far = clampCrop({ zoom: 1, x: -1000, y: -1000 }, W, H, F)
    expect(far.x).toBeCloseTo(256 - 384)
    expect(far.y).toBeCloseTo(0)
  })

  it('zooms around the centre, within 1×–3×', () => {
    const zoomed = zoomTo(initialCrop(W, H, F), 2, W, H, F)
    const square = sourceSquare(zoomed, W, H, F)
    expect(square.size).toBeCloseTo(400)
    expect(square.sx + square.size / 2).toBeCloseTo(600) // still centred on the photo
    expect(square.sy + square.size / 2).toBeCloseTo(400)
    expect(zoomTo(zoomed, 10, W, H, F).zoom).toBe(3)
  })
})

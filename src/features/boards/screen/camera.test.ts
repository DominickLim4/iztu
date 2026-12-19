import { describe, expect, it } from 'vitest'
import { MAX_CAMERAS, cameraKey, cameraOf, parseCameras, withCamera } from './camera'

// The camera of each board (where it was looked at, and how close), kept on this device and never
// in the vault: read back as the device kept it, whatever it holds.

describe('cameras kept on the device', () => {
  it('keeps one camera per board, by its path as the vault compares names', () => {
    let cameras = parseCameras(undefined)
    cameras = withCamera(
      cameras,
      'boards/Ideias.canvas',
      { x: -120.456, y: 33.3, zoom: 1.23456 },
      10,
    )
    expect(cameraOf(cameras, 'boards/ideias.canvas')).toEqual({ x: -120.5, y: 33.3, zoom: 1.235 })
    expect(cameraOf(cameras, 'boards/Outro.canvas')).toBeNull()
    expect(cameraKey('web-123')).toBe('boards-camera:web-123')
  })

  it('reads junk as nothing, and keeps zoom between 10% and 400%', () => {
    expect(parseCameras('lixo')).toEqual({})
    expect(parseCameras([1, 2])).toEqual({})
    const read = parseCameras({
      a: { x: 1, y: 2, zoom: 9, at: 1 },
      b: { x: 'no', y: 2, zoom: 1, at: 1 },
      c: { x: 1, y: 2, zoom: 0.01, at: 1 },
      d: { x: Infinity, y: 2, zoom: 1, at: 1 },
    })
    expect(Object.keys(read).sort()).toEqual(['a', 'c'])
    expect(read['a']?.zoom).toBe(4)
    expect(read['c']?.zoom).toBe(0.1)
  })

  it('remembers the boards looked at last, up to a limit', () => {
    let cameras = parseCameras(undefined)
    for (let at = 0; at < MAX_CAMERAS + 10; at++) {
      cameras = withCamera(cameras, `b${String(at)}.canvas`, { x: at, y: 0, zoom: 1 }, at)
    }
    expect(Object.keys(cameras)).toHaveLength(MAX_CAMERAS)
    expect(cameraOf(cameras, 'b0.canvas')).toBeNull()
    expect(cameraOf(cameras, `b${String(MAX_CAMERAS + 9)}.canvas`)).not.toBeNull()
  })
})

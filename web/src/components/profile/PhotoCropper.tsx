import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { clampCrop, MAX_ZOOM, MIN_ZOOM, zoomTo, type CropState } from '../../lib/photoCrop'

export const CROP_FRAME = 256 // px on screen; the upload is drawn at the API's output size

interface PhotoCropperProps {
  img: HTMLImageElement
  crop: CropState
  onChange: (crop: CropState) => void
}

// Move and zoom the photo inside a square frame until the face fills the circle guide.
// Works with a mouse or finger (drag), the zoom slider, and the keyboard: with the frame
// focused, arrow keys move the photo (Shift = bigger steps), + and − zoom.
export function PhotoCropper({ img, crop, onChange }: PhotoCropperProps) {
  const id = useId()
  const drag = useRef<{ startX: number; startY: number; from: CropState } | null>(null)
  const w = img.naturalWidth
  const h = img.naturalHeight
  const scale = (CROP_FRAME / Math.min(w, h)) * crop.zoom

  const move = (dx: number, dy: number, from = crop) =>
    onChange(clampCrop({ ...from, x: from.x + dx, y: from.y + dy }, w, h, CROP_FRAME))
  const zoom = (value: number) => onChange(zoomTo(crop, value, w, h, CROP_FRAME))

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { startX: event.clientX, startY: event.clientY, from: crop }
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (d) move(event.clientX - d.startX, event.clientY - d.startY, d.from)
  }
  function onPointerUp() {
    drag.current = null
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 32 : 8
    const keys: Record<string, () => void> = {
      // The arrow moves the FACE that way, i.e. the photo the opposite way of what's hidden.
      ArrowLeft: () => move(step, 0),
      ArrowRight: () => move(-step, 0),
      ArrowUp: () => move(0, step),
      ArrowDown: () => move(0, -step),
      '+': () => zoom(crop.zoom + 0.1),
      '=': () => zoom(crop.zoom + 0.1),
      '-': () => zoom(crop.zoom - 0.1),
    }
    const action = keys[event.key]
    if (action) {
      event.preventDefault()
      action()
    }
  }

  return (
    <div className="photo-cropper">
      <div
        className="photo-cropper__frame"
        style={{ width: CROP_FRAME, height: CROP_FRAME }}
        tabIndex={0}
        role="group"
        aria-label="Photo position"
        aria-describedby={`${id}-help`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <img
          src={img.src}
          alt="Your chosen photo"
          draggable={false}
          style={{ width: w * scale, height: h * scale, transform: `translate(${crop.x}px, ${crop.y}px)` }}
        />
        {/* The face guide: what stays visible in round avatars, and where the face should go. */}
        <span className="photo-cropper__mask" aria-hidden="true" />
        <span className="photo-cropper__face" aria-hidden="true" />
      </div>
      <p id={`${id}-help`} className="small muted photo-cropper__help">
        Drag the photo, or use the arrow keys, so your face fills the oval.
      </p>
      <label className="photo-cropper__zoom">
        <span className="small">Zoom</span>
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          onChange={(event) => zoom(Number(event.target.value))}
        />
      </label>
    </div>
  )
}

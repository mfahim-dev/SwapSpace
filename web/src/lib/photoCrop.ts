// Crop maths for the profile photo picker (PhotoCropper). The picture is shown inside a
// square frame; the student moves and zooms it until their face fills the circle guide.
// Kept free of React so it can be unit-tested.

export interface CropState {
  zoom: number // 1 = the photo just covers the frame
  x: number // the photo's top-left corner inside the frame, in screen pixels (≤ 0)
  y: number
}

export const MIN_ZOOM = 1
export const MAX_ZOOM = 3

// Scale that makes the photo exactly cover the frame (the short side fits).
export function coverScale(width: number, height: number, frame: number): number {
  return frame / Math.min(width, height)
}

// Keeps the frame fully covered: no empty edges can be dragged into view.
export function clampCrop(state: CropState, width: number, height: number, frame: number): CropState {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, state.zoom))
  const scale = coverScale(width, height, frame) * zoom
  const minX = frame - width * scale
  const minY = frame - height * scale
  return {
    zoom,
    x: Math.min(0, Math.max(minX, state.x)),
    y: Math.min(0, Math.max(minY, state.y)),
  }
}

// Start centred, at zoom 1.
export function initialCrop(width: number, height: number, frame: number): CropState {
  const scale = coverScale(width, height, frame)
  return { zoom: 1, x: (frame - width * scale) / 2, y: (frame - height * scale) / 2 }
}

// Zoom around the frame's centre, so the face stays where it is.
export function zoomTo(state: CropState, zoom: number, width: number, height: number, frame: number): CropState {
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
  const ratio = next / state.zoom
  const centre = frame / 2
  return clampCrop(
    { zoom: next, x: centre - (centre - state.x) * ratio, y: centre - (centre - state.y) * ratio },
    width,
    height,
    frame,
  )
}

// The square of the ORIGINAL photo that is inside the frame (what gets uploaded).
export function sourceSquare(state: CropState, width: number, height: number, frame: number) {
  const scale = coverScale(width, height, frame) * state.zoom
  return { sx: -state.x / scale, sy: -state.y / scale, size: frame / scale }
}

// Reads a chosen file into an <img> (the browser applies the phone's EXIF rotation).
export function loadImageFile(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('unreadable'))
    }
    img.src = url
  })
}

// Draws the chosen square at `output` × `output` px and returns it as a JPEG. The API
// re-saves it anyway (WebP, metadata removed), so this only keeps the upload small.
export function cropToBlob(img: HTMLImageElement, state: CropState, frame: number, output: number): Promise<Blob> {
  const { sx, sy, size } = sourceSquare(state, img.naturalWidth, img.naturalHeight, frame)
  const canvas = document.createElement('canvas')
  canvas.width = output
  canvas.height = output
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.reject(new Error('no canvas'))
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, sx, sy, size, size, 0, 0, output, output)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no blob'))), 'image/jpeg', 0.9),
  )
}

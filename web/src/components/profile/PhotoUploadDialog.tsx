import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { uploadPhoto, type MyPhoto, type PhotoOptions, type VisibilityOption } from '../../api/profiles'
import { errorMessage } from '../../lib/errorMessage'
import { cropToBlob, initialCrop, loadImageFile, type CropState } from '../../lib/photoCrop'
import { ChoiceGroup } from '../ui/ChoiceGroup'
import { FormDialog } from '../ui/FormDialog'
import { Icon } from '../ui/Icon'
import { CROP_FRAME, PhotoCropper } from './PhotoCropper'

// Photos straight from a phone are big; the crop that is uploaded is ~100 KB.
const MAX_ORIGINAL_BYTES = 20 * 1024 * 1024

interface PhotoUploadDialogProps {
  open: boolean
  options: PhotoOptions
  visibilities: VisibilityOption[]
  currentVisibility: 'everyone' | 'partners'
  onClose: () => void
  onUploaded: (photo: MyPhoto) => void
}

// Rules first (with the reason), then choose → crop with the face guide → who can see it →
// the confirmation every time → "Send for approval". Nothing is visible to others until a
// moderator approves it, and the dialog says so.
export function PhotoUploadDialog({
  open,
  options,
  visibilities,
  currentVisibility,
  onClose,
  onUploaded,
}: PhotoUploadDialogProps) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [crop, setCrop] = useState<CropState | null>(null)
  const [visibility, setVisibility] = useState(currentVisibility)
  const [confirmed, setConfirmed] = useState(false)
  const [errors, setErrors] = useState<{ file?: string; confirmed?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  // Fresh dialog each time it opens.
  const [openedFor, setOpenedFor] = useState(false)
  if (open !== openedFor) {
    setOpenedFor(open)
    if (open) {
      setImg(null)
      setCrop(null)
      setVisibility(currentVisibility)
      setConfirmed(false)
      setErrors({})
      setError(null)
    }
  }

  // The object URL of the chosen photo is freed when it's replaced or the dialog closes.
  useEffect(() => () => (img ? URL.revokeObjectURL(img.src) : undefined), [img])

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // choosing the same file again still fires
    if (!file) return
    setError(null)
    if (!options.types.includes(file.type)) {
      setErrors({ file: 'Choose a JPEG, PNG or WebP photo. (iPhone HEIC photos: share them as JPEG first.)' })
      return
    }
    if (file.size > MAX_ORIGINAL_BYTES) {
      setErrors({ file: 'That file is very large. Choose a photo under 20 MB.' })
      return
    }
    try {
      const loaded = await loadImageFile(file)
      if (Math.min(loaded.naturalWidth, loaded.naturalHeight) < options.minSide) {
        setErrors({ file: `That photo is too small. Use one at least ${options.minSide} × ${options.minSide} pixels.` })
        return
      }
      setErrors({})
      setImg(loaded)
      setCrop(initialCrop(loaded.naturalWidth, loaded.naturalHeight, CROP_FRAME))
    } catch {
      setErrors({ file: "We couldn't open that file as a photo. Try another one." })
    }
  }

  async function submit() {
    const missing = {
      ...(img && crop ? {} : { file: 'Choose a photo first.' }),
      ...(confirmed ? {} : { confirmed: 'Tick the box to confirm it’s a real, recent photo of you.' }),
    }
    setErrors(missing)
    if (!img || !crop || !confirmed) return
    setBusy(true)
    setError(null)
    try {
      const blob = await cropToBlob(img, crop, CROP_FRAME, options.outputSize)
      onUploaded(await uploadPhoto(blob, visibility))
    } catch (err) {
      setError(errorMessage(err)) // e.g. "The photo is too small…" in the API's words
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog
      open={open}
      title="Add a profile photo"
      description={
        <>
          <p>
            So people you exchange with can recognise you at the handover.
            {options.reviewRequired
              ? ' A moderator checks it first.'
              : ' It shows right away; moderators remove photos that break these rules.'}
          </p>
          <ul className="photo-rules">
            {options.rules.map((rule) => (
              <li key={rule}>
                <Icon name="check" size={16} /> {rule}
              </li>
            ))}
          </ul>
        </>
      }
      submitLabel={options.reviewRequired ? 'Send for approval' : 'Use this photo'}
      busyLabel="Uploading…"
      busy={busy}
      error={error}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <div className="field">
        <input
          ref={fileRef}
          id="photo-file"
          type="file"
          className="visually-hidden"
          accept={options.types.join(',')}
          aria-describedby={errors.file ? 'photo-file-error' : undefined}
          onChange={(e) => void choose(e)}
        />
        {img && crop ? (
          <>
            <PhotoCropper img={img} crop={crop} onChange={setCrop} />
            <button type="button" className="link-button small" onClick={() => fileRef.current?.click()}>
              Choose a different photo
            </button>
          </>
        ) : (
          <label htmlFor="photo-file" className="photo-drop">
            <Icon name="user" size={28} />
            <span className="photo-drop__title">Choose a photo</span>
            <span className="small muted">JPEG, PNG or WebP</span>
          </label>
        )}
        {errors.file && (
          <p className="field__error" id="photo-file-error">
            <Icon name="alert" size={16} style={{ marginTop: '0.15rem', flex: 'none' }} />
            <span>{errors.file}</span>
          </p>
        )}
      </div>

      <ChoiceGroup
        legend="Who can see your photo"
        name="photo-visibility"
        hint={visibilities.find((v) => v.value === visibility)?.description}
        choices={visibilities.map((v) => ({ value: v.value, label: v.label }))}
        value={visibility}
        onChange={(v) => setVisibility(v as 'everyone' | 'partners')}
      />

      <div className="field">
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={confirmed}
            aria-invalid={errors.confirmed ? true : undefined}
            aria-describedby={errors.confirmed ? 'photo-confirm-error' : undefined}
            onChange={(e) => {
              setConfirmed(e.target.checked)
              if (e.target.checked) setErrors((x) => ({ ...x, confirmed: undefined }))
            }}
          />
          <span>{options.confirmation}</span>
        </label>
        {errors.confirmed && (
          <p className="field__error" id="photo-confirm-error">
            <Icon name="alert" size={16} style={{ marginTop: '0.15rem', flex: 'none' }} />
            <span>{errors.confirmed}</span>
          </p>
        )}
      </div>
    </FormDialog>
  )
}

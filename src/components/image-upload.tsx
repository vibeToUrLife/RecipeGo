'use client'
import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { publicImageUrl } from '@/lib/image-url'
import { uuid } from '@/lib/uuid'
import { cn } from '@/lib/utils'
import { Camera } from 'lucide-react'
import { toast } from 'sonner'
import { useT } from '@/components/i18n-provider'

// Stored extension is derived from the browser-sniffed MIME type, not the
// user-supplied filename. Must stay in sync with the bucket's allowed_mime_types
// and file_size_limit (migration 20260727120000_storage_limits.sql): Storage
// rejects anything outside them, and a limit we don't know about here can only
// come back as a bare "Upload failed".
const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
// Some pickers hand over a File with an empty `type` — Android's photo picker
// and several file managers do it routinely. The bytes are still a JPEG, so
// recover the type from the filename instead of refusing a good photo.
const EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}
const MAX_BYTES = 5 * 1024 * 1024 // keep equal to the bucket's file_size_limit

function mimeOf(file: File): string | undefined {
  // Not a real type, but some apps on Android give a JPEG it all the same.
  if (file.type === 'image/jpg') return 'image/jpeg'
  if (file.type) return MIME_EXT[file.type] ? file.type : undefined
  return EXT_MIME[file.name.split('.').pop()?.toLowerCase() ?? '']
}

// The longest side a recipe photo needs; past it are pixels no page shows.
const MAX_SIDE = 2000
// Under this, a photo that's no bigger than MAX_SIDE goes up untouched.
const SMALL_BYTES = 1.5 * 1024 * 1024

// A phone photo is often several MB and 4000px or more across: past the
// bucket's limit, and slow to load for no gain. A big one is redrawn at most
// MAX_SIDE across as a JPEG, usually a few hundred KB, turned the way the
// camera held it. A small one goes up as it is, under the type we settled on:
// Storage matches the uploaded part's own type against allowed_mime_types, and
// slice() only relabels the bytes. Null for a file that isn't a picture, or only
// part of one: it would take the place of a good photo and show as nothing.
async function shrink(file: File, mime: string): Promise<Blob | null> {
  const original = file.type === mime ? file : file.slice(0, file.size, mime)
  if (typeof createImageBitmap !== 'function') return original
  const picture = await opened(original)
  if (!picture) return null
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height))
    if (scale === 1 && file.size <= SMALL_BYTES) return original
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(picture.width * scale)
    canvas.height = Math.round(picture.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return original
    // JPEG has no transparency: a PNG's clear parts go white, not black.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(picture.source, 0, 0, canvas.width, canvas.height)
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    return jpeg && jpeg.size < file.size ? jpeg : original
  } catch {
    return original
  } finally {
    picture.close()
  }
}

type Picture = { source: CanvasImageSource; width: number; height: number; close: () => void }

// The picture in a file, turned the way the camera held it; null if there's none.
async function opened(photo: Blob): Promise<Picture | null> {
  try {
    const bitmap = await createImageBitmap(photo, { imageOrientation: 'from-image' })
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
  } catch {
    // An older iPhone doesn't know the option, and refuses good photos with it:
    // big ones went up as they were, or not at all. An <img> turns by itself.
  }
  const url = URL.createObjectURL(photo)
  const close = () => URL.revokeObjectURL(url)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close }
  } catch {
    close()
    return null
  }
}

// Storage's rejections all arrive as one opaque object; say which wall was hit,
// because each has a different fix (shrink the photo / re-run the SQL / sign in).
function reasonKey(error: { status?: number; statusCode?: string; message?: string }): string {
  const code = `${error.statusCode ?? error.status ?? ''} ${error.message ?? ''}`.toLowerCase()
  if (code.includes('413') || code.includes('too large') || code.includes('maximum allowed size')) return 'img.tooLarge'
  if (code.includes('415') || code.includes('mime type')) return 'img.unsupportedType'
  if (code.includes('404') || code.includes('bucket not found')) return 'img.storageMissing'
  if (code.includes('403') || code.includes('401') || code.includes('row-level security') || code.includes('unauthorized')) return 'img.notAllowed'
  return 'img.uploadFailed'
}

// A photo in a form. onUploaded: save the new one somewhere straight away
// (RecipeForm does, on a recipe that exists) and say whether that worked. Without
// it the photo only goes into the form, to be saved with it. onBusy: a photo is
// on its way up, or no longer is, so the form can wait for it.
interface PhotoProps {
  name: string
  defaultPath?: string | null
  onUploaded?: (path: string) => Promise<boolean>
  onBusy?: (busy: boolean) => void
}

// What there is of it to show and to press. `inputs` has to be in the form: what
// it's sent with, and the phone's own way to take or pick one.
export function usePhoto({ name, defaultPath, onUploaded, onBusy }: PhotoProps) {
  const t = useT()
  const [path, setPath] = useState<string>(defaultPath ?? '')
  // The one that's no longer in storage.
  const [lost, setLost] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  // Whether it's still in the form: left, or with the step gone, a photo that's
  // on its way up ends nowhere, and isn't said to be there.
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => { here.current = false }
  }, [])

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    // Clear the picker first. A file input fires no change event when you choose
    // the same file twice, so without this a failed upload could only be retried
    // by reloading the page — the button just looked dead.
    input.value = ''
    if (!file) return
    const mime = mimeOf(file)
    if (!mime) { toast.error(t('img.unsupportedType')); return }
    setBusy(true)
    onBusy?.(true)
    try {
      const photo = await shrink(file, mime)
      if (!photo) { toast.error(t('img.unreadable')); return }
      if (photo.size > MAX_BYTES) { toast.error(t('img.tooLarge')); return }
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { toast.error(t('img.signInAgain')); return }
      const key = `${user.id}/${uuid()}.${MIME_EXT[photo.type]}`
      const { error } = await supabase.storage
        .from('recipe-images')
        .upload(key, photo, { upsert: true, contentType: photo.type })
      if (error) { console.error(error); toast.error(t(reasonKey(error))); return }
      setPath(key)
      // A save that fails still leaves the photo in the form, so Save keeps it.
      if (onUploaded && await onUploaded(key).catch(() => false)) toast.success(t('img.saved'))
      else if (!here.current) return
      else if (onUploaded) toast.error(t('img.notSaved'))
      else toast.success(t('img.uploaded'))
    } catch (err) {
      // storage-js re-throws anything that isn't a StorageError (offline, CORS,
      // a proxy that eats the request) and getUser() can reject too. Uncaught,
      // that skipped setBusy(false) and pinned the button on "Uploading…".
      console.error(err)
      toast.error(t('img.uploadFailed'))
    } finally {
      setBusy(false)
      onBusy?.(false)
    }
  }

  const preview = path && path !== lost ? publicImageUrl(path) : null
  // A draft's photo may have gone from storage since: one that's in no recipe is
  // cleared out after a week (lib/data/photos.ts). It's only taken to be gone if
  // storage says so, and not for want of a signal. It's sent with the form all
  // the same, for the server to leave out: without it, the recipe would lose the
  // one that somebody has given it meanwhile.
  async function notShown() {
    const found = await fetch(preview!, { method: 'HEAD' }).catch(() => null)
    if (found?.status !== 400 && found?.status !== 404) return
    setLost(path)
    if (here.current) toast.info(t('img.gone'))
  }

  return {
    busy,
    pick: () => inputRef.current?.click(),
    // eslint-disable-next-line @next/next/no-img-element
    image: preview && <img src={preview} alt="" onError={notShown} className="size-full object-cover" />,
    inputs: (
      <>
        {/* Always there, so FormData arrays stay index-aligned (each step has one). */}
        <input type="hidden" name={name} value={path} />
        {lost && <input type="hidden" name="check_photos" value="1" />}
        <input
          ref={inputRef}
          type="file"
          accept={[...Object.keys(MIME_EXT), 'image/jpg'].join(',')}
          className="hidden"
          onChange={onPick}
        />
      </>
    ),
  }
}

// A recipe's own photo, beside its name.
export function ImageUpload({ name = 'image_path', ...photo }: Partial<PhotoProps>) {
  const t = useT()
  const { busy, pick, image, inputs } = usePhoto({ name, ...photo })
  return (
    <div>
      {inputs}
      <button
        type="button"
        onClick={pick}
        disabled={busy}
        aria-label={t(busy ? 'img.uploading' : image ? 'img.changeImage' : 'form.photo')}
        className={cn(
          'relative flex size-20 shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border text-xs text-muted-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
          image ? 'bg-muted' : 'border-dashed border-primary/40 hover:bg-muted',
        )}
      >
        {image ?? (
          <>
            <Camera className="size-5 text-primary" />
            {t(busy ? 'img.uploading' : 'form.photo')}
          </>
        )}
        {image && <span className="absolute inset-x-0 bottom-0 bg-black/65 py-0.5 text-center text-white">{t(busy ? 'img.uploading' : 'img.change')}</span>}
      </button>
    </div>
  )
}

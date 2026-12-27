import 'server-only'
import { after } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { createAdminClient, hasServiceKey } from '@/utils/supabase/admin'
import type { RecipeFormData } from '@/lib/db-types'

// Photos are files in Storage. A recipe and its steps only say which are theirs,
// so when one goes, or gets another photo, the file has to be taken out as well:
// left there, it opens for whoever still has its address. Anyone in a room can
// delete its recipes but only their own photos, so that's done with the service
// role key. Without it on the server the photos stay, as they did before.

const BUCKET = 'recipe-images'
const AT_ONCE = 100 // the most unused_photos (in the database) names in one go
const MOST_ROUNDS = 10

type WithPhotos = { image_path: string | null; steps: { image_path: string | null }[] | null }

export const photosIn = (recipe: WithPhotos): string[] =>
  [recipe.image_path, ...(recipe.steps ?? []).map((s) => s.image_path)].filter((photo) => photo !== null)

// The photos of a recipe, or of all in a room: to be asked before they're
// changed or deleted, which not getting an answer doesn't stand in the way of.
export async function photosOf(what: { recipe: string } | { room: string }): Promise<string[]> {
  const recipes = (await createClient()).from('recipes').select('image_path, steps(image_path)')
  const { data, error } = await ('recipe' in what ? recipes.eq('id', what.recipe) : recipes.eq('room_id', what.room))
  if (error) console.error('Could not look up photos', error)
  return ((data ?? []) as WithPhotos[]).flatMap(photosIn)
}

// Takes photos out of storage once the response has gone: of these, left by a
// recipe just deleted or changed, the ones nothing uses any more, and others
// that nothing has used for a week (the database says which). One that can't be
// taken out now is among those later.
export function clearUnusedPhotos(left: string[]): void {
  if (!hasServiceKey()) return
  after(async () => {
    try {
      const db = createAdminClient()
      for (let round = 0; round < MOST_ROUNDS; round++) {
        const unused = await db.rpc('unused_photos', { p_left: left })
        if (unused.error) throw unused.error
        const photos = unused.data as string[]
        if (!photos.length) return
        const { error } = await db.storage.from(BUCKET).remove(photos)
        if (error) throw error
        if (photos.length < AT_ONCE) return
      }
    } catch (e) {
      console.error('Could not take unused photos out of storage', e)
    }
  })
}

// A recipe about to be saved from a form opened before someone deleted it, or
// changed it: without the photos that went with that, which would show as
// nothing. A recipe's own is left out of what's saved, so that it keeps the one
// it has now, if any.
const KEY = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[A-Za-z0-9]+$/
export async function withoutLostPhotos(input: RecipeFormData): Promise<RecipeFormData> {
  if (!hasServiceKey()) return input
  const bucket = createAdminClient().storage.from(BUCKET)
  const lost = new Set<string>()
  await Promise.all(
    [input.image_path, ...input.steps.map((s) => s.image_path)].map(async (photo) => {
      if (!photo || !KEY.test(photo)) return
      // Not being able to tell counts as there.
      const { data: there } = await bucket.exists(photo).catch(() => ({ data: true }))
      if (!there) lost.add(photo)
    }),
  )
  const { image_path, ...rest } = input
  return {
    ...rest,
    ...(image_path === undefined || (image_path && lost.has(image_path)) ? {} : { image_path }),
    steps: input.steps
      .map((s) => (s.image_path && lost.has(s.image_path) ? { ...s, image_path: null } : s))
      .filter((s) => s.text || s.image_path)
      .map((s, i) => ({ ...s, step_number: i + 1 })),
  }
}

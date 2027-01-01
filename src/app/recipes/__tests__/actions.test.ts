import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  redirect: vi.fn((to: string) => { throw new Error(`to ${to}`) }),
}))
vi.mock('next/cache', () => ({ refresh: vi.fn(), revalidatePath: vi.fn() }))
vi.mock('@/lib/i18n-server', () => ({ getLocale: vi.fn(async () => 'zh'), getT: async () => (k: string, vars?: object) => (vars ? `${k} ${JSON.stringify(vars)}` : k) }))
vi.mock('@/lib/data/recipes', () => ({
  createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), deleteRecipes: vi.fn(), getRecipe: vi.fn(), getRecipeNamed: vi.fn(), setFavourite: vi.fn(), setRecipeImage: vi.fn(),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/data/photos', async (importOriginal) => ({
  photosIn: (await importOriginal<typeof import('@/lib/data/photos')>()).photosIn,
  photosOf: vi.fn(), clearUnusedPhotos: vi.fn(), withoutLostPhotos: vi.fn(),
}))
import { refresh, revalidatePath } from 'next/cache'
import { addSamplesAction, removeRecipe, removeSamplesAction, saveRecipe, saveRecipeImageAction, setFavouriteAction } from '@/app/recipes/actions'
import { getLocale } from '@/lib/i18n-server'
import { samplesIn } from '@/lib/recipe/samples'
import { createRecipe, deleteRecipe, deleteRecipes, getRecipe, getRecipeNamed, setFavourite, setRecipeImage, updateRecipe } from '@/lib/data/recipes'
import { clearUnusedPhotos, photosOf, withoutLostPhotos } from '@/lib/data/photos'
import type { RecipeWithChildren } from '@/lib/db-types'

// A form as the browser sends it: a value, or one for each row.
function form(fields: Record<string, string | string[]>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries({ title: 'Soup', ...fields })) {
    for (const v of [value].flat()) data.append(name, v)
  }
  return data
}
const saving = (fields: Record<string, string | string[]>) => saveRecipe(null, form(fields))
const created = () => vi.mocked(createRecipe).mock.calls[0]?.[0]

beforeEach(() => {
  vi.mocked(createRecipe).mockReset().mockResolvedValue('r9')
  vi.mocked(updateRecipe).mockReset().mockResolvedValue({ status: 'saved', id: 'r1' })
  vi.mocked(getRecipe).mockReset().mockResolvedValue(null)
  vi.mocked(getRecipeNamed).mockReset().mockResolvedValue(null)
  vi.mocked(refresh).mockClear()
  vi.mocked(photosOf).mockReset().mockResolvedValue([])
  vi.mocked(clearUnusedPhotos).mockReset()
  vi.mocked(withoutLostPhotos).mockReset().mockImplementation(async (input) => input)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('saveRecipe', () => {
  it('saves what the form holds and moves on to the recipe', async () => {
    await expect(saving({
      description: ' Warm ', servings: '2', prep_minutes: '', cook_minutes: '0', difficulty: 'easy', category: 'soup', room_id: 'room-1',
      source_url: '', image_path: 'u1/a.jpg', image_path_was: '',
      ing_qty: ['1.5', '', '3'], ing_unit: ['kg', 'bucket', ''], ing_name: [' leeks ', 'salt', '  '],
      step_text: ['Chop', ''], step_image: ['', ''],
    })).rejects.toThrow('to /recipes/r9')
    expect(created()).toEqual({
      title: 'Soup', description: 'Warm', servings: 2, prep_minutes: null, cook_minutes: 0, difficulty: 'easy', category: 'soup', room_id: 'room-1',
      source_url: null, image_path: 'u1/a.jpg',
      ingredients: [
        { name: 'leeks', quantity: 1.5, unit: 'kg', category: expect.any(String), position: 0 },
        { name: 'salt', quantity: null, unit: null, category: expect.any(String), position: 1 },
      ],
      steps: [{ step_number: 1, text: 'Chop', image_path: null }],
    })
  })

  // A step with a photo and no words used to be dropped, photo and all.
  it('keeps a step that’s only a photo', async () => {
    await expect(saving({ step_text: ['', 'Eat', ' '], step_image: ['u1/a.jpg', '', ''] })).rejects.toThrow('to ')
    expect(created()?.steps).toEqual([
      { step_number: 1, text: '', image_path: 'u1/a.jpg' },
      { step_number: 2, text: 'Eat', image_path: null },
    ])
  })

  it('leaves the kind of dish to be told from the recipe, unless one there is was picked', async () => {
    await expect(saving({ category: '' })).rejects.toThrow('to ')
    await expect(saving({ category: 'pudding' })).rejects.toThrow('to ')
    expect(vi.mocked(createRecipe).mock.calls.map(([input]) => input.category)).toEqual([null, null])
  })

  it('asks for a title when there are only spaces', async () => {
    expect(await saving({ title: '   ' })).toEqual({ error: 'form.titleNeeded', folded: false })
    expect(createRecipe).not.toHaveBeenCalled()
  })

  // The database refuses them with an error, which used to lose the whole form.
  it.each([
    ['too many minutes', { cook_minutes: '99999999999' }],
    ['minutes below nothing', { prep_minutes: '-5' }],
    ['half a serving', { servings: '1.5' }],
    ['no servings at all', { servings: '0' }],
    ['an amount that isn’t a number', { ing_name: 'flour', ing_qty: 'lots' }],
    ['an endless amount', { ing_name: 'flour', ing_qty: 'Infinity' }],
  ])('says a number is wrong: %s', async (_, fields) => {
    expect(await saving(fields)).toEqual({ error: 'form.badNumber', folded: true })
    expect(createRecipe).not.toHaveBeenCalled()
  })

  // Nothing the form takes is cut off without a word, so it's told here. The
  // description is among what the form keeps folded away, which is then opened.
  it.each([
    ['the title', { title: 'Soup '.repeat(41) }, 'Soup Soup Soup Soup Soup Soup ', 200, false],
    ['the description', { description: '汤'.repeat(10_001) }, '汤'.repeat(30), 10_000, true],
    ['an ingredient', { ing_name: ['leeks', 'x'.repeat(501)], ing_qty: ['', ''] }, 'x'.repeat(30), 500, false],
    ['a step', { step_text: ['Chop', 'Stir '.repeat(2001)] }, 'Stir Stir Stir Stir Stir Stir ', 10_000, false],
  ])('says which text is too long: %s', async (_, fields, start, n, folded) => {
    expect(await saving(fields)).toEqual({ error: `form.tooLong ${JSON.stringify({ start, n })}`, folded })
    expect(createRecipe).not.toHaveBeenCalled()
  })
  it('takes them up to there, spaces around them aside', async () => {
    await expect(saving({
      title: ` ${'x'.repeat(200)} `, description: 'x'.repeat(10_000), ing_name: 'x'.repeat(500), ing_qty: '', step_text: ` ${'x'.repeat(10_000)}\n`,
    })).rejects.toThrow('to /recipes/r9')
  })

  it.each([
    ['a name that’s taken', { code: '23505' }, 'form.duplicateName', false],
    ['a room you’ve left', { code: '42501' }, 'form.notInRoom', true],
    ['anything else', new Error('down'), 'form.saveFailed', false],
  ])('answers with a message for %s, not an error', async (_, error, message, folded) => {
    vi.mocked(createRecipe).mockRejectedValue(error)
    expect(await saving({})).toEqual({ error: message, folded })
  })

  // It was saved, and the answer got lost: pressed again, it said the name was
  // taken, and the recipe was offered as unsaved each time another was begun.
  describe('of a recipe that’s there already, just like that', () => {
    const fields = {
      title: ' Soup ', description: 'Warm\r\nand good', servings: '', room_id: 'room-1', image_path: 'u1/a.jpg', image_path_was: '',
      ing_name: ['leeks', ''], ing_qty: ['0.3333333333333333', ''], ing_unit: ['cup', ''], step_text: ['Chop ', ''], step_image: ['', ''],
    }
    const there = {
      id: 'r7', title: 'Soup', description: 'Warm\nand good', servings: 1, prep_minutes: null, cook_minutes: null, room_id: 'room-1', difficulty: null, category: null,
      source_url: null, image_path: 'u1/a.jpg', updated_at: 'now',
      ingredients: [{ name: 'leeks', quantity: 1 / 3, unit: 'cup' }], steps: [{ text: 'Chop', image_path: null }],
    } as unknown as RecipeWithChildren
    beforeEach(() => {
      vi.mocked(createRecipe).mockRejectedValue({ code: '23505' })
      vi.mocked(updateRecipe).mockResolvedValue({ status: 'changed', updatedAt: 'now' })
    })

    it('goes on to it', async () => {
      vi.mocked(getRecipeNamed).mockResolvedValue(there)
      await expect(saving(fields)).rejects.toThrow('to /recipes/r7')
      expect(getRecipeNamed).toHaveBeenCalledWith('Soup', 'room-1')
    })

    it('but not to another of the same name', async () => {
      vi.mocked(getRecipeNamed).mockResolvedValue({ ...there, servings: 2 })
      expect(await saving(fields)).toEqual({ error: 'form.duplicateName', folded: false })
      vi.mocked(getRecipeNamed).mockRejectedValue(new Error('down'))
      expect(await saving(fields)).toEqual({ error: 'form.duplicateName', folded: false })
    })

    it('doesn’t take one’s own changes for someone else’s', async () => {
      vi.mocked(getRecipe).mockResolvedValue(there)
      await expect(saving({ ...fields, id: 'r7', seen: 'then' })).rejects.toThrow('to /recipes/r7')
      expect(await saving({ ...fields, id: 'r7', seen: 'then', title: 'Stew' })).toMatchObject({ seen: 'now' })
    })
  })

  // What was begun days ago may have a photo that's been cleared away since.
  it('leaves out photos lost since a draft was begun, when it’s gone on with', async () => {
    vi.mocked(withoutLostPhotos).mockImplementation(async (input) => ({ ...input, steps: [] }))
    await expect(saving({ step_text: 'Chop', step_image: 'u1/lost.jpg' })).rejects.toThrow('to ')
    await expect(saving({ step_text: 'Chop', step_image: 'u1/lost.jpg', check_photos: '1' })).rejects.toThrow('to ')
    expect(vi.mocked(createRecipe).mock.calls.map(([input]) => input.steps.length)).toEqual([1, 0])
  })

  describe('of a recipe that exists', () => {
    const changing = (fields: Record<string, string | string[]> = {}, before: Parameters<typeof saveRecipe>[0] = null) =>
      saveRecipe(before, form({ id: 'r1', seen: 'then', image_path: 'u1/a.jpg', image_path_was: 'u1/a.jpg', ...fields }))

    it('leaves out a photo that wasn’t touched, so one someone else gave it stays', async () => {
      await expect(changing()).rejects.toThrow('to /recipes/r1')
      const [id, input, seen] = vi.mocked(updateRecipe).mock.calls[0]
      expect([id, seen]).toEqual(['r1', 'then'])
      expect('image_path' in input).toBe(false)
    })

    it('sends a new one', async () => {
      await expect(changing({ image_path: 'u1/b.jpg' })).rejects.toThrow('to ')
      expect(vi.mocked(updateRecipe).mock.calls[0][1].image_path).toBe('u1/b.jpg')
    })

    it('tells of someone else’s changes, with what to send to save over them', async () => {
      vi.mocked(updateRecipe).mockResolvedValue({ status: 'changed', updatedAt: 'now' })
      expect(await changing()).toEqual({ error: 'form.changedMeanwhile', seen: 'now' })
      // The page has theirs from then on, for when they'd rather have that.
      expect(refresh).toHaveBeenCalledOnce()
      vi.mocked(updateRecipe).mockResolvedValue({ status: 'saved', id: 'r1' })
      await expect(changing({ over: 'now' })).rejects.toThrow('to ')
      expect(vi.mocked(updateRecipe).mock.calls.map(([, , seen]) => seen)).toEqual(['then', 'now'])
    })

    it('tells that it’s gone, and saves it as a new one when asked again', async () => {
      vi.mocked(updateRecipe).mockResolvedValue({ status: 'gone' })
      const gone = await changing()
      expect(gone).toEqual({ error: 'form.recipeGone', gone: true })
      // The form leaves the id out from then on, and a refusal doesn't undo that.
      const again = form({ image_path: 'u1/a.jpg', image_path_was: 'u1/a.jpg' })
      vi.mocked(createRecipe).mockRejectedValueOnce({ code: '23505' })
      expect(await saveRecipe(gone, again)).toEqual({ error: 'form.duplicateName', gone: true, folded: false })
      await expect(saveRecipe(gone, again)).rejects.toThrow('to /recipes/r9')
      // New to the database, so the photo has to be sent.
      expect(vi.mocked(createRecipe).mock.calls[1][0].image_path).toBe('u1/a.jpg')
    })

    it('has the photos that were taken off cleared away, once it’s saved', async () => {
      vi.mocked(photosOf).mockResolvedValue(['u1/a.jpg', 'u1/one.jpg', 'u1/two.jpg'])
      await expect(changing({ image_path: 'u1/b.jpg', step_text: ['Chop', 'Fry'], step_image: ['u1/two.jpg', 'u1/new.jpg'] })).rejects.toThrow('to ')
      expect(photosOf).toHaveBeenCalledWith({ recipe: 'r1' })
      expect(vi.mocked(photosOf).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(updateRecipe).mock.invocationCallOrder[0])
      expect(vi.mocked(clearUnusedPhotos).mock.calls).toEqual([[['u1/a.jpg', 'u1/one.jpg']]])
    })

    it('clears nothing away when they’re all still there, or it wasn’t saved', async () => {
      vi.mocked(photosOf).mockResolvedValue(['u1/a.jpg', 'u1/one.jpg'])
      await expect(changing({ step_text: 'Chop', step_image: 'u1/one.jpg' })).rejects.toThrow('to ')
      vi.mocked(updateRecipe).mockResolvedValue({ status: 'changed', updatedAt: 'now' })
      await changing({ image_path: 'u1/b.jpg' })
      vi.mocked(updateRecipe).mockResolvedValue({ status: 'gone' })
      await changing({ image_path: 'u1/b.jpg' })
      expect(clearUnusedPhotos).not.toHaveBeenCalled()
    })

    it('leaves out photos lost to someone else’s changes when it’s saved over those', async () => {
      await expect(changing()).rejects.toThrow('to ')
      expect(withoutLostPhotos).not.toHaveBeenCalled() // an ordinary save has none
      vi.mocked(withoutLostPhotos).mockImplementation(async (input) => ({ ...input, steps: [] }))
      await expect(changing({ step_text: 'Chop', step_image: 'u1/lost.jpg' }, { error: 'e', seen: 'now' })).rejects.toThrow('to ')
      expect(vi.mocked(updateRecipe).mock.calls[1][1].steps).toEqual([])
      await expect(saveRecipe({ error: 'e', gone: true }, form({ step_text: 'Chop', step_image: 'u1/lost.jpg' }))).rejects.toThrow('to ')
      expect(created()?.steps).toEqual([])
    })
  })
})

describe('a photo saved on its own', () => {
  it('has the one before it cleared away', async () => {
    vi.mocked(photosOf).mockResolvedValue(['u1/a.jpg'])
    vi.mocked(setRecipeImage).mockImplementation(async (_, image) => {
      vi.mocked(photosOf).mockResolvedValue([image])
      return true
    })
    expect(await saveRecipeImageAction('r1', 'u1/b.jpg')).toEqual({ ok: true })
    expect(vi.mocked(clearUnusedPhotos).mock.calls).toEqual([[['u1/a.jpg']]])
  })

  it('but not when it couldn’t be saved', async () => {
    vi.mocked(photosOf).mockResolvedValue(['u1/a.jpg'])
    vi.mocked(setRecipeImage).mockResolvedValue(false)
    expect(await saveRecipeImageAction('r1', 'u1/b.jpg')).toEqual({ ok: false })
    expect(clearUnusedPhotos).not.toHaveBeenCalled()
  })
})

describe('setFavouriteAction', () => {
  beforeEach(() => {
    vi.mocked(setFavourite).mockReset().mockResolvedValue()
    vi.mocked(revalidatePath).mockClear()
  })

  it('marks it, or takes the mark off, and has every list show so', async () => {
    expect(await setFavouriteAction('r1', true)).toEqual({})
    expect(await setFavouriteAction('r1', false)).toEqual({})
    expect(vi.mocked(setFavourite).mock.calls).toEqual([['r1', true], ['r1', false]])
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([['/', 'layout'], ['/', 'layout']])
  })

  it.each([['deleted', '23503'], ['in a room you’ve left', '42501']])('says so when the recipe has been %s, and takes it off the page', async (_, code) => {
    vi.mocked(setFavourite).mockRejectedValue({ code })
    expect(await setFavouriteAction('r1', true)).toEqual({ error: 'plan.recipeGone' })
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('passes on what else goes wrong', async () => {
    vi.mocked(setFavourite).mockRejectedValue(new Error('down'))
    await expect(setFavouriteAction('r1', true)).rejects.toThrow('down')
  })
})

describe('removeRecipe', () => {
  const recipe = (fields: object) => ({ id: 'r1', room_id: null, image_path: null, ingredients: [], steps: [], ...fields }) as unknown as RecipeWithChildren

  it('deletes it with its photos and its steps’, and goes back to the list it was on', async () => {
    vi.mocked(deleteRecipe).mockReset().mockResolvedValue()
    vi.mocked(getRecipe).mockResolvedValue(recipe({ room_id: 'room-1', image_path: 'u1/a.jpg', steps: [{ image_path: null }, { image_path: 'u2/s.jpg' }] }))
    await expect(removeRecipe('r1')).rejects.toThrow('to /rooms/room-1')
    expect(deleteRecipe).toHaveBeenCalledWith('r1')
    expect(vi.mocked(clearUnusedPhotos).mock.calls).toEqual([[['u1/a.jpg', 'u2/s.jpg']]])
    vi.mocked(getRecipe).mockResolvedValue(recipe({}))
    await expect(removeRecipe('r1')).rejects.toThrow('to /?home=1')
  })

  it('leaves the photos alone when it can’t be deleted', async () => {
    vi.mocked(getRecipe).mockResolvedValue(recipe({ image_path: 'u1/a.jpg' }))
    vi.mocked(deleteRecipe).mockReset().mockRejectedValue(new Error('down'))
    await expect(removeRecipe('r1')).rejects.toThrow('down')
    expect(clearUnusedPhotos).not.toHaveBeenCalled()
  })
})

describe('the sample recipes', () => {
  const titles = (locale: 'en' | 'zh') => samplesIn(locale).map((sample) => sample.title)
  const made = () => vi.mocked(createRecipe).mock.calls.map(([input]) => input.title)
  beforeEach(() => {
    let n = 0
    vi.mocked(createRecipe).mockReset().mockImplementation(async () => `s${++n}`)
    vi.mocked(deleteRecipes).mockReset().mockResolvedValue()
    vi.mocked(revalidatePath).mockClear()
  })

  it('come in the language that’s used, the first of them last, as the newest shows first', async () => {
    expect(await addSamplesAction()).toEqual({ ids: ['s1', 's2', 's3', 's4', 's5', 's6'] })
    expect(made()).toEqual(titles('zh').reverse())
    vi.mocked(createRecipe).mockClear()
    vi.mocked(getLocale).mockResolvedValueOnce('en')
    await addSamplesAction()
    expect(made()).toEqual(titles('en').reverse())
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([['/', 'layout'], ['/', 'layout']])
  })

  it('leave out what’s there already, put there from another phone', async () => {
    vi.mocked(createRecipe).mockRejectedValueOnce({ code: '23505' })
    expect((await addSamplesAction()).ids).toHaveLength(5)
    vi.mocked(createRecipe).mockReset().mockRejectedValue({ code: '23505' })
    expect(await addSamplesAction()).toEqual({ ids: [] })
    expect(deleteRecipes).not.toHaveBeenCalled()
  })

  it('are all there or none, when something goes wrong half way', async () => {
    vi.mocked(createRecipe).mockReset().mockResolvedValueOnce('s1').mockResolvedValueOnce('s2').mockRejectedValue(new Error('down'))
    await expect(addSamplesAction()).rejects.toThrow('down')
    expect(vi.mocked(deleteRecipes).mock.calls).toEqual([[['s1', 's2']]])
    // Nor does it hide what went wrong, when they can't be taken out either.
    vi.mocked(createRecipe).mockReset().mockResolvedValueOnce('s1').mockRejectedValue(new Error('down'))
    vi.mocked(deleteRecipes).mockRejectedValue(new Error('down as well'))
    await expect(addSamplesAction()).rejects.toThrow(/^down$/)
  })

  it('go again on Undo', async () => {
    expect(await removeSamplesAction(['s1', 's2'])).toEqual({})
    expect(vi.mocked(deleteRecipes).mock.calls).toEqual([[['s1', 's2']]])
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([['/', 'layout']])
  })
})

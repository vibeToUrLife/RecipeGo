import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  redirect: vi.fn((to: string) => { throw new Error(`to ${to}`) }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/i18n-server', () => ({ getT: async () => (k: string) => k }))
vi.mock('@/lib/data/recipes', () => ({
  createRecipe: vi.fn(), updateRecipe: vi.fn(), deleteRecipe: vi.fn(), getRecipe: vi.fn(), setRecipeImage: vi.fn(),
}))
import { saveRecipe } from '@/app/recipes/actions'
import { createRecipe, updateRecipe } from '@/lib/data/recipes'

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
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('saveRecipe', () => {
  it('saves what the form holds and moves on to the recipe', async () => {
    await expect(saving({
      description: ' Warm ', servings: '2', prep_minutes: '', cook_minutes: '0', difficulty: 'easy', room_id: 'room-1',
      source_url: '', image_path: 'u1/a.jpg', image_path_was: '',
      ing_qty: ['1.5', '', '3'], ing_unit: ['kg', 'bucket', ''], ing_name: [' leeks ', 'salt', '  '],
      step_text: ['Chop', ''], step_image: ['', ''],
    })).rejects.toThrow('to /recipes/r9')
    expect(created()).toEqual({
      title: 'Soup', description: 'Warm', servings: 2, prep_minutes: null, cook_minutes: 0, difficulty: 'easy', room_id: 'room-1',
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

  it('asks for a title when there are only spaces', async () => {
    expect(await saving({ title: '   ' })).toEqual({ error: 'form.titleNeeded' })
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
    expect(await saving(fields)).toEqual({ error: 'form.badNumber' })
    expect(createRecipe).not.toHaveBeenCalled()
  })

  it.each([
    ['a name that’s taken', { code: '23505' }, 'form.duplicateName'],
    ['a room you’ve left', { code: '42501' }, 'form.notInRoom'],
    ['anything else', new Error('down'), 'form.saveFailed'],
  ])('answers with a message for %s, not an error', async (_, error, message) => {
    vi.mocked(createRecipe).mockRejectedValue(error)
    expect(await saving({})).toEqual({ error: message })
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
    })

    it('tells that it’s gone, and saves it as a new one when asked again', async () => {
      vi.mocked(updateRecipe).mockResolvedValue({ status: 'gone' })
      const gone = await changing()
      expect(gone).toEqual({ error: 'form.recipeGone', gone: true })
      // The form leaves the id out from then on, and a refusal doesn't undo that.
      const again = form({ image_path: 'u1/a.jpg', image_path_was: 'u1/a.jpg' })
      vi.mocked(createRecipe).mockRejectedValueOnce({ code: '23505' })
      expect(await saveRecipe(gone, again)).toEqual({ error: 'form.duplicateName', gone: true })
      await expect(saveRecipe(gone, again)).rejects.toThrow('to /recipes/r9')
      // New to the database, so the photo has to be sent.
      expect(vi.mocked(createRecipe).mock.calls[1][0].image_path).toBe('u1/a.jpg')
    })
  })
})

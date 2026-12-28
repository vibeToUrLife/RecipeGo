import type { Aisle, Unit } from '@/lib/types'
import type { MealSlot } from '@/lib/plan/week'
import type { Category } from '@/lib/recipe/category'

export interface Recipe {
  id: string
  user_id: string
  title: string
  description: string | null
  image_path: string | null
  servings: number
  prep_minutes: number | null
  cook_minutes: number | null
  difficulty: 'easy' | 'medium' | 'hard' | null
  source_url: string | null
  created_at: string
  updated_at: string
  room_id: string | null
  // The kind of dish picked for it, if one was.
  category: Category | null
}

// What a recipe is found by, besides its name (see lib/recipe/filter.ts).
interface Findable {
  // The kind of dish picked for it, or else what it's told to be.
  kind: Category
  // One of the favourites of whoever is signed in.
  favourite: boolean
}

// A recipe as the lists have it: with its ingredients' names, so a search finds
// it by one.
export interface LibraryRecipe extends Findable, Pick<Recipe, 'id' | 'title' | 'image_path' | 'servings' | 'prep_minutes' | 'cook_minutes'> {
  ingredient_names: string[]
}

export interface Ingredient {
  id: string
  recipe_id: string
  name: string
  quantity: number | null
  unit: Unit
  category: Aisle
  position: number
}

export interface Step {
  id: string
  recipe_id: string
  step_number: number
  text: string
  image_path: string | null
}

export interface RecipeWithChildren extends Recipe, Findable {
  ingredients: Ingredient[]
  steps: Step[]
}

export interface RecipeFormData {
  title: string
  description: string | null
  servings: number
  prep_minutes: number | null
  cook_minutes: number | null
  difficulty: 'easy' | 'medium' | 'hard' | null
  category: Category | null
  source_url: string | null
  // Left out when it hasn't been touched, so a photo someone else gave the
  // recipe meanwhile stays.
  image_path?: string | null
  room_id: string | null
  ingredients: Array<{ name: string; quantity: number | null; unit: Unit; category: Aisle; position: number }>
  steps: Array<{ step_number: number; text: string; image_path: string | null }>
}

export interface Room {
  id: string
  name: string
  owner_id: string
  created_at: string
}

export interface RoomMember {
  room_id: string
  user_id: string
  role: 'owner' | 'member'
  joined_at: string
}

export interface RoomInvite {
  id: string
  room_id: string
  email: string
  invited_by: string
  status: 'pending' | 'accepted' | 'declined'
  created_at: string
}

export interface MemberWithName extends RoomMember {
  display_name: string | null
}

export interface PendingInvite {
  id: string
  room_id: string
  room_name: string
  // Who it's from, if they go by a name.
  invited_by_name: string | null
  created_at: string
}

// A room's invite link: whoever has it can join, till it runs out.
export interface RoomLink {
  token: string
  expires_at: string
}

// Where such a link leads, for whoever was sent it.
export interface LinkedRoom {
  room_id: string
  room_name: string
  owner_name: string | null
  // In it already.
  joined: boolean
}

export type { MealSlot }

export interface MealPlanEntry {
  id: string
  user_id: string
  room_id: string | null
  recipe_id: string
  plan_date: string
  meal_slot: MealSlot
  servings: number
  // Free-text reminder for this one planned meal ("double the chilli"). Null
  // when there isn't one.
  note: string | null
  // When it was ticked as eaten. It stays on the plan, shown as eaten, but is
  // left out of the week's shopping. Null until then.
  eaten_at: string | null
  created_at: string
}

// An entry joined with the bit the grid needs to render.
export interface MealPlanEntryView extends MealPlanEntry {
  // Null: this person can't see the recipe any more (it was moved out of the room).
  recipe_title: string | null
}

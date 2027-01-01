import { categorizeIngredient } from '@/lib/aisles'
import type { RecipeFormData } from '@/lib/db-types'
import type { Locale } from '@/lib/i18n'
import type { Category } from '@/lib/recipe/category'
import { splitLine } from '@/lib/recipe/ingredient-text'
import type { Unit } from '@/lib/types'

// A few dishes that are easy to cook, for somebody new to put in their empty
// library and try the app with: one of most kinds, each with amounts to scale
// and minutes to time. Ingredients are lines as they'd be typed in the form, and
// what nobody would buy (water) is in the steps alone.
interface Sample {
  title: string
  kind: Category
  servings: number
  prep: number
  cook: number
  ingredients: string[]
  steps: string[]
}

const SAMPLES: Record<Locale, { about: string; recipes: Sample[] }> = {
  zh: {
    about: '示范食谱，可以随便改。不想要的话，点右上角「⋯」就能删除。',
    recipes: [
      {
        title: '番茄炒蛋', kind: 'egg', servings: 2, prep: 5, cook: 10,
        ingredients: ['鸡蛋 3个', '番茄 2个', '糖 1茶匙', '油 2汤匙', '盐', '葱'],
        steps: [
          '番茄切块，葱切葱花。鸡蛋加一小撮盐打散。',
          '热锅下一半的油，倒入蛋液，刚凝固就盛起来。',
          '下剩下的油，番茄用中火炒 3 分钟，炒到出汁，加糖和盐。',
          '倒回鸡蛋翻匀，撒上葱花。',
        ],
      },
      {
        title: '可乐鸡翅', kind: 'meat', servings: 3, prep: 10, cook: 25,
        ingredients: ['鸡翅中 10个', '可乐 330ml', '姜 3片', '生抽 2汤匙', '老抽 1茶匙', '油 1汤匙'],
        steps: [
          '鸡翅两面各划两刀，冷水下锅，水开后煮 2 分钟，捞起沥干。',
          '热锅下油，鸡翅煎到两面金黄，放姜片炒香。',
          '倒入可乐、生抽和老抽，中火煮 15 分钟。',
          '转大火收汁，汁变浓、裹住鸡翅就关火。',
        ],
      },
      {
        title: '蒜蓉炒青菜', kind: 'vegetable', servings: 2, prep: 5, cook: 5,
        ingredients: ['青菜 300g', '蒜 4瓣', '油 1汤匙', '盐'],
        steps: [
          '青菜洗干净，沥干水。蒜切末。',
          '热锅下油，用小火把一半蒜末炒香。',
          '下青菜，大火炒 2 分钟，加盐和剩下的蒜末，翻匀就盛起来。',
        ],
      },
      {
        title: '紫菜蛋花汤', kind: 'soup', servings: 3, prep: 3, cook: 8,
        ingredients: ['紫菜 10g', '鸡蛋 2个', '香油 1茶匙', '盐', '葱'],
        steps: [
          '鸡蛋打散，葱切葱花，紫菜撕成小块。',
          '煮开 800 毫升水，放紫菜煮 1 分钟。',
          '转小火，慢慢淋入蛋液，等 10 秒再轻轻搅开。',
          '加盐和香油，撒上葱花。',
        ],
      },
      {
        title: '虾仁炒饭', kind: 'staple', servings: 2, prep: 10, cook: 10,
        ingredients: ['冷饭 2碗', '虾仁 150g', '鸡蛋 2个', '生抽 1汤匙', '油 2汤匙', '盐', '葱'],
        steps: [
          '虾仁擦干，葱切葱花，鸡蛋打散，冷饭用勺子压松。',
          '热锅下一半的油，虾仁炒 2 分钟，变色后盛起来。',
          '下剩下的油，倒入蛋液，半凝固时下冷饭，大火炒 3 分钟，炒到饭粒分开。',
          '加生抽和盐，倒回虾仁，撒葱花翻匀。',
        ],
      },
      {
        title: '椰香西米露', kind: 'dessert', servings: 3, prep: 5, cook: 25,
        ingredients: ['西米 80g', '椰浆 200ml', '糖 4汤匙'],
        steps: [
          '煮开一大锅水，倒入西米，中火煮 10 分钟，边煮边搅，免得粘锅。',
          '关火，盖上锅盖焖 10 分钟，西米变透明后捞起，过一下冷水。',
          '椰浆加 200 毫升水和糖，小火煮到糖化开，不用煮滚。',
          '放入西米拌匀。冰过更好吃。',
        ],
      },
    ],
  },
  en: {
    about: 'A sample recipe. Change it as you like, or delete it from the “⋯” at the top right.',
    recipes: [
      {
        title: 'Tomato and egg stir-fry', kind: 'egg', servings: 2, prep: 5, cook: 10,
        ingredients: ['3 eggs', '2 tomatoes', '1 spring onion', '1 tsp sugar', '2 tbsp oil', 'salt'],
        steps: [
          'Cut the tomatoes into chunks and slice the spring onion. Beat the eggs with a pinch of salt.',
          'Heat half the oil, pour in the eggs, and take them out as soon as they’re set.',
          'Add the rest of the oil and fry the tomatoes for 3 minutes, until they’re juicy. Add the sugar and some salt.',
          'Put the eggs back in, toss, and scatter the spring onion on top.',
        ],
      },
      {
        title: 'Cola chicken wings', kind: 'meat', servings: 3, prep: 10, cook: 25,
        ingredients: ['10 chicken wings', '330 ml cola', '3 slices ginger', '2 tbsp light soy sauce', '1 tsp dark soy sauce', '1 tbsp oil'],
        steps: [
          'Make two cuts in each side of the wings. Put them in cold water, bring it to the boil, and cook for 2 minutes. Drain.',
          'Fry the wings in the oil until both sides are golden, then add the ginger.',
          'Pour in the cola and both soy sauces, and simmer for 15 minutes.',
          'Turn up the heat until the sauce is thick and clings to the wings.',
        ],
      },
      {
        title: 'Garlic greens', kind: 'vegetable', servings: 2, prep: 5, cook: 5,
        ingredients: ['300 g leafy greens', '4 cloves garlic', '1 tbsp oil', 'salt'],
        steps: [
          'Wash the greens and let them drain. Chop the garlic.',
          'Fry half the garlic in the oil over a low heat, until it smells good.',
          'Add the greens and stir-fry over a high heat for 2 minutes. Stir in some salt and the rest of the garlic.',
        ],
      },
      {
        title: 'Seaweed egg drop soup', kind: 'soup', servings: 3, prep: 3, cook: 8,
        ingredients: ['10 g dried seaweed', '2 eggs', '1 spring onion', '1 tsp sesame oil', 'salt'],
        steps: [
          'Beat the eggs, slice the spring onion, and tear up the seaweed.',
          'Bring 800 ml of water to the boil, add the seaweed, and cook for 1 minute.',
          'Turn the heat down and slowly pour in the eggs. Wait 10 seconds, then stir gently.',
          'Season with salt and the sesame oil, and scatter the spring onion on top.',
        ],
      },
      {
        title: 'Prawn fried rice', kind: 'staple', servings: 2, prep: 10, cook: 10,
        ingredients: ['400 g cold cooked rice', '150 g peeled prawns', '2 eggs', '2 spring onions', '1 tbsp soy sauce', '2 tbsp oil', 'salt'],
        steps: [
          'Pat the prawns dry, slice the spring onions, beat the eggs, and break up the rice with a spoon.',
          'Heat half the oil and fry the prawns for 2 minutes, until they turn pink. Take them out.',
          'Add the rest of the oil and the eggs. While they’re still soft, add the rice and fry over a high heat for 3 minutes, until the grains come apart.',
          'Stir in the soy sauce, some salt, the prawns, and the spring onions.',
        ],
      },
      {
        title: 'Coconut sago pudding', kind: 'dessert', servings: 3, prep: 5, cook: 25,
        ingredients: ['80 g sago', '200 ml coconut milk', '4 tbsp sugar'],
        steps: [
          'Bring a big pan of water to the boil, add the sago, and cook for 10 minutes. Keep stirring, so it doesn’t stick.',
          'Take it off the heat, cover, and leave for 10 minutes, until the sago is clear. Rinse it in cold water.',
          'Warm the coconut milk with 200 ml of water and the sugar, until the sugar has melted. It doesn’t need to boil.',
          'Stir in the sago. It’s even better cold.',
        ],
      },
    ],
  },
}

// As the form would send them, in the order they're to show in the library.
export function samplesIn(locale: Locale): RecipeFormData[] {
  const { about, recipes } = SAMPLES[locale]
  return recipes.map(({ title, kind, servings, prep, cook, ingredients, steps }) => ({
    title,
    description: about,
    servings,
    prep_minutes: prep,
    cook_minutes: cook,
    difficulty: 'easy',
    category: kind,
    source_url: null,
    image_path: null,
    room_id: null,
    ingredients: ingredients.map((line, position) => {
      const { name, qty, unit } = splitLine(line) ?? { name: line, qty: '', unit: '' }
      return { name, quantity: qty ? Number(qty) : null, unit: (unit || null) as Unit, category: categorizeIngredient(name), position }
    }),
    steps: steps.map((text, i) => ({ step_number: i + 1, text, image_path: null })),
  }))
}

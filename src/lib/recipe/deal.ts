// A draw from a pile of recipes, for when nobody can decide what to eat: so many
// cards, face down, of which they turn one over. However many recipes there are,
// it's as easy to see.
export const CARDS = 3

// The recipes to deal, by their ids: any of them, but one that's been turned over
// already (`seen`, the longest ago first) only when there aren't enough others,
// and then the longest ago first.
export function deal(ids: string[], seen: string[] = [], random: () => number = Math.random): string[] {
  const others = shuffled(ids.filter((id) => !seen.includes(id)), random)
  const again = seen.filter((id) => ids.includes(id))
  return shuffled([...others, ...again].slice(0, CARDS), random)
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const pile = [...items]
  for (let last = pile.length - 1; last > 0; last--) {
    // A random() of exactly 1 would be one past the end.
    const any = Math.min(last, Math.floor(random() * (last + 1)))
    ;[pile[last], pile[any]] = [pile[any], pile[last]]
  }
  return pile
}

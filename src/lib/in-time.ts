// How long the sign-in service gets to answer. Its library goes on trying for
// half a minute, by when whoever's waiting has long given up.
const PATIENCE_MS = 8_000

// What it answered, or null when that took too long.
export async function inTime<T>(answer: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<null>((resolve) => { timer = setTimeout(resolve, PATIENCE_MS, null) })
  return Promise.race([answer, late]).finally(() => clearTimeout(timer))
}

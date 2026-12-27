// Stands in for the Supabase client in tests of the data code. A query is
// whatever calls built it, in any order, and is answered by the test; so a test
// says what a query is for rather than spelling out the chain it's written as.
export interface Query {
  // The table, or the function's name for a call to one.
  on: string
  calls: { method: string; args: unknown[] }[]
}
type Answer = { data?: unknown; error?: unknown }

// The arguments of a query's first call to a method, or undefined.
export const argsOf = (q: Query, method: string) => q.calls.find((c) => c.method === method)?.args
// Whether it was built with this call, e.g. asked(q, 'eq', 'room_id', 'r1').
export const asked = (q: Query, method: string, ...args: unknown[]) =>
  q.calls.some((c) => c.method === method && args.every((a, i) => JSON.stringify(c.args[i]) === JSON.stringify(a)))

export function fakeDb(answer: (q: Query) => Answer | undefined, user: { id: string } | null = { id: 'me' }) {
  const queries: Query[] = []
  function build(q: Query): unknown {
    queries.push(q)
    const self: unknown = new Proxy({}, {
      get(_, method: string) {
        if (method === 'then') {
          return (done: (a: Answer) => unknown, failed: (e: unknown) => unknown) =>
            Promise.resolve({ data: null, error: null, ...answer(q) }).then(done, failed)
        }
        return (...args: unknown[]) => {
          q.calls.push({ method, args })
          return self
        }
      },
    })
    return self
  }
  return {
    queries,
    client: {
      auth: { getUser: async () => ({ data: { user }, error: null }) },
      from: (table: string) => build({ on: table, calls: [] }),
      rpc: (name: string, args: unknown) => build({ on: name, calls: [{ method: 'rpc', args: [args] }] }),
    },
  }
}

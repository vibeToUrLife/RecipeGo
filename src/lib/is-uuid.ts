// Whether an id from an address could be one of ours. The database answers one
// that couldn't (a link that lost a letter on the way) with an error, not with
// "no such row".
export function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
}

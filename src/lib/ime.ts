import type { KeyboardEvent } from 'react'

// Whether a key press belongs to an input method: typing Chinese, Enter picks
// or finishes the word being spelled, and must not send what's typed so far.
// Safari reports that Enter as an ordinary one, but for its old key code.
export function isComposing(e: KeyboardEvent): boolean {
  return e.nativeEvent.isComposing || e.keyCode === 229
}

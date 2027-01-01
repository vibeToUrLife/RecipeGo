import { LEAVING } from '@/lib/leaving'

// Next calls this as it starts on the way to another page (lib/use-request.ts,
// lib/whole-page.ts).
export function onRouterTransitionStart(address: string) {
  window.dispatchEvent(new CustomEvent(LEAVING, { detail: address }))
}

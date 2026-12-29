import { LEAVING } from '@/lib/leaving'

// Next calls this as it starts on the way to another page (lib/use-request.ts).
export function onRouterTransitionStart() {
  window.dispatchEvent(new Event(LEAVING))
}

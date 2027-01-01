import type { ReactNode } from 'react'

// What a recipe is opened for (components/recipe-detail.tsx). On a phone it stays at
// the foot of the screen, over the main pages (--action-bar, app/globals.css),
// unless the phone is on its side, with no height to spare. The page goes on under
// it, fading away, and can be pressed there but for the buttons.
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-action-bar
      className="my-4 pinned:pointer-events-none pinned:fixed pinned:inset-x-0 pinned:bottom-[calc(var(--foot)+var(--bottom-nav))] pinned:z-14 pinned:my-0 pinned:foot-fade pinned:px-4 pinned:pb-2.5 print:hidden"
    >
      <div className="@container mx-auto flex max-w-3xl gap-2.5 pinned:*:pointer-events-auto">{children}</div>
    </div>
  )
}

import type { ReactNode } from 'react'
import { BrandMark } from '@/components/icons'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

// What the pages for signing in, and for joining a room by its link, look like:
// a card on its own, without the app's frame around it.
export function LoginCard({ subtitle, children }: { subtitle?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-[min(1.875rem,9vw)]"><BrandMark className="size-[1.2em]" />RecipeGo</CardTitle>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  )
}

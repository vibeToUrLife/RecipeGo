import { getShoppingList } from '@/lib/data/shopping'
import { listPantry } from '@/lib/data/pantry'
import { atHomeFor } from '@/lib/cook/at-home'
import { createClient } from '@/utils/supabase/server'
import { AppNav } from '@/components/app-nav'
import { ShoppingListView } from '@/components/shopping-list-view'
import { getT } from '@/lib/i18n-server'
import { renderedAt } from '@/lib/rendered-at'
import { CartIcon } from '@/components/icons'

export default async function ShoppingListPage() {
  const supabase = await createClient()
  const at = renderedAt()
  const [items, atHome, { data: { user } }, t] = await Promise.all([getShoppingList(), listPantry(), supabase.auth.getUser(), getT()])
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-2xl px-4 py-4 lg:py-6">
        {/* On a phone the bar at its foot says so. */}
        <h1 className="mb-4 flex items-center gap-2 font-serif text-2xl text-primary max-lg:sr-only"><CartIcon className="size-6" />{t('shop.title')}</h1>
        <ShoppingListView items={items} atHome={atHomeFor(items.map((i) => i.name), atHome)} userId={user?.id} renderedAt={at} />
      </main>
    </>
  )
}

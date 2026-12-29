import { getShoppingList } from '@/lib/data/shopping'
import { listPantry } from '@/lib/data/pantry'
import { atHomeFor } from '@/lib/cook/at-home'
import { createClient } from '@/utils/supabase/server'
import { AppNav } from '@/components/app-nav'
import { ShoppingListView } from '@/components/shopping-list-view'
import { getT } from '@/lib/i18n-server'
import { CartIcon } from '@/components/icons'

export default async function ShoppingListPage() {
  const supabase = await createClient()
  // When this was read, so a copy kept for offline can tell it's old.
  // eslint-disable-next-line react-hooks/purity -- a server page renders once per request
  const renderedAt = Date.now()
  const [items, atHome, { data: { user } }, t] = await Promise.all([getShoppingList(), listPantry(), supabase.auth.getUser(), getT()])
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="mb-4 flex items-center gap-2 font-serif text-2xl text-primary"><CartIcon className="size-6" />{t('shop.title')}</h1>
        <ShoppingListView items={items} atHome={atHomeFor(items.map((i) => i.name), atHome)} userId={user?.id} renderedAt={renderedAt} />
      </main>
    </>
  )
}

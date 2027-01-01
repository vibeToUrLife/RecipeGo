import { getShoppingList } from '@/lib/data/shopping'
import { listPantry } from '@/lib/data/pantry'
import { atHomeFor } from '@/lib/cook/at-home'
import { createClient } from '@/utils/supabase/server'
import { AppNav } from '@/components/app-nav'
import { PageHeading, PageTitle } from '@/components/page-title'
import { ShoppingListView } from '@/components/shopping-list-view'
import { getT } from '@/lib/i18n-server'
import { renderedAt } from '@/lib/rendered-at'

export default async function ShoppingListPage() {
  const supabase = await createClient()
  const at = renderedAt()
  const [items, atHome, { data: { user } }, t] = await Promise.all([getShoppingList(), listPantry(), supabase.auth.getUser(), getT()])
  return (
    <>
      <AppNav title={<PageTitle label="nav.shoppingList" />} />
      <main className="mx-auto max-w-2xl px-4 pt-2 pb-6 lg:pt-6">
        <PageHeading>{t('shop.title')}</PageHeading>
        <ShoppingListView items={items} atHome={atHomeFor(items.map((i) => i.name), atHome)} userId={user?.id} renderedAt={at} />
      </main>
    </>
  )
}

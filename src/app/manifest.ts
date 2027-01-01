import type { MetadataRoute } from 'next'
import { PAGE_COLOURS } from '@/lib/page-colours'

// Lets RecipeGo be added to a phone's home screen and open full screen, like an
// app, without the browser's address bar and toolbar. iPhones take their icon
// from apple-icon.png beside this file; Android takes the ones below, from
// public/. What Android shows while the app starts is the icon's black, which
// suits either theme: there's only the one.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'RecipeGo',
    short_name: 'RecipeGo',
    description: 'Save recipes and build smart shopping lists.',
    start_url: '/',
    display: 'standalone',
    background_color: '#111113',
    theme_color: PAGE_COLOURS.light,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

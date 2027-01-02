import { PAGE_COLOURS } from '@/lib/page-colours'

// What an iPhone shows from the moment RecipeGo is tapped on its home screen
// until the page first paints: an image the page names for that phone's exact
// screen (a link rel="apple-touch-startup-image"), or, with none, a blank
// screen, which can last a while when the phone has been away from the app.
// Each image here is the welcome animation's first frame, the page's colour
// with nothing on it yet (components/splash.tsx), so opening the app goes
// straight from the tap into the animation. Drawn by app/launch/[image]/route.ts.
//
// iOS takes these when the app is added to the home screen, and keeps them: one
// added before they last changed shows the old one until it's added anew.

export type LaunchTheme = keyof typeof PAGE_COLOURS

// Every iPhone screen iOS 26 runs on, in CSS pixels and pixels per CSS pixel.
// The image for each is exactly that size in pixels, or iOS shows none.
const SCREENS = [
  { width: 375, height: 667, ratio: 2 }, // SE (2nd and 3rd generation)
  { width: 414, height: 896, ratio: 2 }, // 11
  { width: 375, height: 812, ratio: 3 }, // 11 Pro, 12 mini, 13 mini
  { width: 414, height: 896, ratio: 3 }, // 11 Pro Max
  { width: 390, height: 844, ratio: 3 }, // 12, 12 Pro, 13, 13 Pro, 14, 16e
  { width: 428, height: 926, ratio: 3 }, // 12 Pro Max, 13 Pro Max, 14 Plus
  { width: 393, height: 852, ratio: 3 }, // 14 Pro, 15, 15 Pro, 16
  { width: 430, height: 932, ratio: 3 }, // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  { width: 402, height: 874, ratio: 3 }, // 16 Pro, 17, 17 Pro
  { width: 420, height: 912, ratio: 3 }, // Air
  { width: 440, height: 956, ratio: 3 }, // 16 Pro Max, 17 Pro Max
] as const

export type LaunchImage = { file: string; width: number; height: number; theme: LaunchTheme; media: string }

// Light and dark, each only in its own.
export const LAUNCH_IMAGES: LaunchImage[] = SCREENS.flatMap(({ width, height, ratio }) =>
  (Object.keys(PAGE_COLOURS) as LaunchTheme[]).map((theme) => ({
    file: `${width * ratio}x${height * ratio}-${theme}.png`,
    width: width * ratio,
    height: height * ratio,
    theme,
    media: `(prefers-color-scheme: ${theme}) and (device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
  }))
)

// For the layout's metadata (appleWebApp.startupImage). The colour is in the
// address only so that a changed one has another: an iPhone that kept the old
// picture from before, added anew, could otherwise take that one again.
export const launchStartupImages = () =>
  LAUNCH_IMAGES.map(({ file, theme, media }) => ({ url: `/launch/${file}?${PAGE_COLOURS[theme].slice(1)}`, media }))

// iOS draws them only for a page marked apple-mobile-web-app-capable, and
// shows a black screen without. Next.js now writes the newer
// mobile-web-app-capable alone for appleWebApp (vercel/next.js#74524), which
// iOS doesn't read for this, so the layout adds Apple's own as well.
export const APPLE_WEB_APP_CAPABLE = { 'apple-mobile-web-app-capable': 'yes' } as const

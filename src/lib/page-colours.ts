// A page's colour, --background of app/globals.css, for what has to know it where
// that isn't there: the browser's own bars (app/layout.tsx), the picture a phone
// shows while the app starts (lib/launch-screens.ts), its manifest, and the pages
// that bring their own stylesheet. The service worker's (public/sw.js) has it
// written out.
export const PAGE_COLOURS = { light: '#f2f2f6', dark: '#000000' } as const

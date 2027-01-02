// Run in the page's head (app/layout.tsx): the theme they chose, or the phone's
// own, is on <html> before there's anything to draw. next-themes sets it too, with
// a script at the start of the body (components/theme-provider.tsx). But once the
// stylesheet has come, and there's a body, a browser may draw the page before it
// gets to that one: in the dark theme, light for a moment.
export const THEME_SCRIPT = `(function(){try{var html=document.documentElement,theme=localStorage.getItem('theme')||'system';if(theme==='system')theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(theme==='dark'||theme==='light'){html.classList.add(theme);html.style.colorScheme=theme}}catch(e){}})()`

import type { Metadata, Viewport } from "next";
import { Inter, Fraunces } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { I18nProvider } from "@/components/i18n-provider";
import { ThemeProvider } from "@/components/theme-provider";
import { ServiceWorker } from "@/components/service-worker";
import { Splash } from "@/components/splash";
import { WatchAnswers } from "@/components/watch-answers";
import { NeverBlank } from "@/components/never-blank";
import { DoubleTaps } from "@/components/double-taps";
import { RememberTimeZone } from "@/components/remember-time-zone";
import { MISSING_FILES_SCRIPT } from "@/lib/missing-files";
import { WELCOMED_SCRIPT } from "@/lib/welcome";
import { APPLE_WEB_APP_CAPABLE, launchStartupImages } from "@/lib/launch-screens";
import { getLocale } from "@/lib/i18n-server";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const fraunces = Fraunces({ subsets: ["latin"], display: "swap", axes: ["opsz"], variable: "--font-fraunces" });

const about = { title: "RecipeGo", description: "Save recipes and build smart shopping lists." };

export const metadata: Metadata = {
  ...about,
  // What a chat shows of a link to the app: an invite to a room, or a recipe.
  metadataBase: new URL(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "localhost:3000"}`),
  openGraph: { ...about, siteName: "RecipeGo", type: "website", images: [{ url: "/icon-512.png", width: 512, height: 512 }] },
  // On an iPhone's home screen it's named RecipeGo and opens full screen (see
  // manifest.ts). The default status bar keeps the page below it, so the sticky
  // header stays where it is. While it opens, it shows the welcome animation's
  // terracotta (lib/launch-screens.ts).
  appleWebApp: { title: "RecipeGo", statusBarStyle: "default", startupImage: launchStartupImages() },
  other: { ...APPLE_WEB_APP_CAPABLE },
};

// The page takes the whole of a phone's screen, the strip at its foot and the
// sides of the camera too, and keeps what matters clear of them (globals.css).
// Otherwise what's pinned to the foot of the screen stops above that strip on
// an iPhone, with the page going by underneath.
// The phone's status bar and browser bar take the header's colour in each theme.
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fefdfc" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0907" },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${inter.variable} ${fraunces.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased min-h-screen">
        {/* Before anything paints: a session that has seen the welcome animation
            doesn't see it again (lib/welcome.ts). */}
        <script dangerouslySetInnerHTML={{ __html: WELCOMED_SCRIPT }} />
        {/* And before a file of the app's can have failed to come. */}
        <script dangerouslySetInnerHTML={{ __html: MISSING_FILES_SCRIPT }} />
        <I18nProvider locale={locale}>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            {/* After the theme's own script, so the dark theme's colour is set. */}
            <Splash />
            {children}
            {/* Clear of what's at the foot of a phone's screen, and of the camera
                at its side. */}
            <Toaster
              richColors
              offset={{ bottom: "calc(24px + var(--pinned-foot))", right: "calc(24px + env(safe-area-inset-right, 0px))" }}
              mobileOffset={{ bottom: "calc(16px + var(--pinned-foot))" }}
            />
            <ServiceWorker />
            <WatchAnswers />
            <NeverBlank />
            <DoubleTaps />
            <RememberTimeZone />
          </ThemeProvider>
        </I18nProvider>
      </body>
    </html>
  );
}

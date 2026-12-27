import type { NextConfig } from 'next'

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL

const nextConfig: NextConfig = {
  images: {
    // Resizing photos counts against this project's allowance, and anyone can
    // ask for it: only the app's own are, not those in someone else's Supabase.
    remotePatterns: supabase ? [new URL('/storage/v1/object/public/recipe-images/**', supabase)] : [],
  },
  poweredByHeader: false,
  // `next dev` would otherwise write notes for coding agents into an AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  headers: async () => [{
    source: '/:path*',
    headers: [
      // No other site can show this one inside its own pages.
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
    ],
  }],
}
export default nextConfig

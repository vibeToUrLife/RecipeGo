import type { ReactNode } from 'react'

// The dishes on the welcome animation's table (components/splash.tsx), seen from
// above, for the plates that no photo of their own is on (lib/dishes.ts). They're
// drawn in the greys of their plate (globals.css, .splash-dish), black on a white
// one and white on a black one, and about its middle, 60 from it to its rim.

// So many of a thing, evenly round the middle and so far out from it.
function round(many: number, out: number, thing: ReactNode, from = 0) {
  return Array.from({ length: many }, (_, i) => (
    <g key={i} transform={`rotate(${from + (i * 360) / many}) translate(0 ${-out})`}>{thing}</g>
  ))
}

const LINES = { fill: 'none', strokeLinecap: 'round' } as const

const FISH = (
  <>
    <g transform="rotate(-24)">
      <path fill="var(--ink)" d="M24 1 45-15C40-5 40 7 45 17ZM-40 2C-28-21 6-24 29 1 6 26-28 25-40 2Z" />
      <circle fill="var(--well)" cx="-29" cy="-3" r="3" />
      <path {...LINES} stroke="var(--well)" strokeWidth="2" d="M-20-14C-13-5-13 8-20 18M-6-12C-1-7-1-2-6 3M6-10C11-5 11 0 6 5M-6 5C-1 9-1 13-6 17M6 6C10 9 10 12 6 14" />
    </g>
    <g transform="translate(26 30)">
      <circle fill="var(--well)" stroke="var(--soft)" strokeWidth="2.6" r="9.7" />
      {round(6, 4.6, <path fill="var(--soft)" d="M0-2.6 2 2.4H-2Z" />)}
    </g>
    <path {...LINES} stroke="var(--mid)" strokeWidth="3.4" d="M-30-32-16-38M-22-27-9-30M-34 24-26 34" />
  </>
)

const DUMPLINGS = (
  <>
    {round(5, 27, (
      <>
        <path fill="#fff" d="M-17 7C-17-14 17-14 17 7 9 13-9 13-17 7Z" />
        <path {...LINES} stroke="var(--line)" strokeWidth="1.6" d="M-13 1C-12-8 12-8 13 1M-7.5-9.6-5.9-5M0-11.6V-6.6M7.5-9.6 5.9-5" />
      </>
    ))}
    <circle fill="var(--mid)" stroke="var(--ink)" strokeWidth="2.5" r="8.3" />
  </>
)

const PRAWNS = (
  <>
    {round(5, 26, (
      <g transform="rotate(64)">
        <path {...LINES} stroke="var(--mid)" strokeWidth="12" d="M-12 8C-15-12 9-17 13 2" />
        <path {...LINES} stroke="var(--well)" strokeWidth="1.8" d="M-6.2-12.6-2.8-5.6M2.6-13.6 2-6M10.4-9 5.4-3.4" />
        <path fill="var(--mid)" d="M9 2 18 15 12.6 13.4 9 19 7 5Z" />
      </g>
    ))}
    <path {...LINES} stroke="var(--mid)" strokeWidth="3.4" d="M-4-3 4 3M4-4-3 4" />
  </>
)

const LEAF = (
  <>
    <path fill="#fff" d="M-6-6C-12 10-12 27 0 30 12 27 12 10 6-6Z" />
    <path fill="var(--ink)" d="M0-37C15-35 18-15 7-3 3 2-3 2-7-3-18-15-15-35 0-37Z" />
    <path {...LINES} stroke="var(--well)" strokeWidth="1.5" strokeOpacity="0.6" d="M0-30V12M0-14 7-22M0-14-7-22" />
  </>
)
const GREENS = (
  <>
    <g transform="translate(-25 -3) rotate(22)">{LEAF}</g>
    <g transform="translate(25 -3) rotate(-22)">{LEAF}</g>
    <g transform="translate(0 9) rotate(180)">{LEAF}</g>
    <path {...LINES} stroke="var(--soft)" strokeWidth="4.8" d="M0-28h0M-4-19h0M36 30h0M-36 31h0" />
  </>
)

const ROLL = (
  <>
    <circle fill="#fff" stroke="var(--ink)" strokeWidth="3.2" r="11.9" />
    <circle fill="var(--mid)" r="4.4" />
  </>
)
const ROLLS = <>{round(6, 29, ROLL, 30)}{ROLL}</>

const NOODLES = (
  <>
    <circle fill="var(--faint)" r="50" />
    <path {...LINES} stroke="#fff" strokeWidth="5" d="M-36-8C-24-34 20-40 34-12M-32-2C-22-26 18-32 28-8M-27 4C-18-18 14-24 22-4M-34 14C-10-10 24-6 38 8M-30 22C-8 0 20 4 34 16M-22 30C-4 12 16 14 27 25" />
    <g transform="translate(-14 14) rotate(-18)">
      <ellipse fill="#fff" rx="14" ry="11.5" />
      <circle fill="var(--mid)" r="6" />
    </g>
    <path fill="var(--ink)" d="M-8-12H8V10H-8Z" transform="translate(15 -18) rotate(24)" />
    <path {...LINES} stroke="var(--mid)" strokeWidth="3.4" d="M14 18 20 22M4 28 10 25M26 2 31 7" />
    <path {...LINES} stroke="var(--ink)" strokeWidth="4.6" d="M32-54V48M40.5-50V46" transform="rotate(38)" />
  </>
)

const SOUP = (
  <>
    <circle fill="var(--soft)" r="50" />
    <g fill="#fff">
      <rect x="-27" y="-24" width="17" height="17" rx="3.5" transform="rotate(-14 -18 -16)" />
      <rect x="6" y="-31" width="16" height="16" rx="3.5" transform="rotate(20 14 -23)" />
      <rect x="-10" y="12" width="18" height="18" rx="3.5" transform="rotate(9 -1 21)" />
      <rect x="18" y="2" width="14" height="14" rx="3" transform="rotate(-20 25 9)" />
    </g>
    <g fill="none" stroke="var(--ink)" strokeWidth="2.6">
      <circle cx="-4" cy="-2" r="4.6" />
      <circle cx="-30" cy="8" r="4" />
      <circle cx="-22" cy="24" r="4.6" />
      <circle cx="24" cy="26" r="4.2" />
      <circle cx="33" cy="-12" r="4" />
      <circle cx="-5" cy="-37" r="4" />
      <circle cx="12" cy="-3" r="3" />
    </g>
  </>
)

const BUN = (
  <>
    <circle fill="#fff" r="19" />
    <path {...LINES} stroke="var(--line)" strokeWidth="1.6" d="M3.4 0Q8 .8 10.7 6.5M2.4 2.4Q5.1 6.2 2.9 12.2M0 3.4Q-.8 8-6.5 10.7M-2.4 2.4Q-6.2 5.1-12.2 2.9M-3.4 0Q-8-.8-10.7-6.5M-2.4-2.4Q-5.1-6.2-2.9-12.2M0-3.4Q.8-8 6.5-10.7M2.4-2.4Q6.2-5.1 12.2-2.9" />
  </>
)
const BUNS = (
  <>
    <path {...LINES} stroke="var(--faint)" strokeWidth="5" d="M-46-26H46M-52-10H52M-53 6H53M-50 22H50M-38 38H38" />
    {round(3, 23, BUN)}
  </>
)

// Round the table, clockwise from the top. Every second plate is a black one (in
// the dark, one of a lighter grey): each is on the plate it stands out on.
export const DISHES = [FISH, DUMPLINGS, PRAWNS, GREENS, ROLLS, NOODLES, SOUP, BUNS]

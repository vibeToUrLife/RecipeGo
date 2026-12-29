'use client'
import { useState } from 'react'
import Link from 'next/link'
import type { LibraryRecipe } from '@/lib/db-types'
import { matches } from '@/lib/recipe/filter'
import { lastLook } from '@/lib/recipe/last-look'
import { useT } from '@/components/i18n-provider'
import { Button } from '@/components/ui/button'
import { RecipeFilterChips } from '@/components/recipe-filter-chips'

const COLORS = ['primary', 'accent', 'secondary']
const CX = 110
const CY = 110
const R = 104

// Point on the wheel edge at a clockwise angle (degrees) measured from the top.
function edge(angleDeg: number) {
  const a = (angleDeg * Math.PI) / 180
  return { x: CX + R * Math.sin(a), y: CY - R * Math.cos(a) }
}

const LABEL_R = R * 0.62

// As much of a name as fits in `room`, in units of the text's size: a Chinese
// character is about twice as wide as a letter.
function fit(title: string, room: number): string {
  const width = (char: string) => (char.charCodeAt(0) >= 0x2e80 ? 1 : 0.55)
  const chars = [...title]
  if (chars.reduce((sum, char) => sum + width(char), 0) <= room) return title
  let left = room - width('…')
  return chars.slice(0, chars.findIndex((char) => (left -= width(char)) < 0)).join('').trimEnd() + '…'
}

// A wheel of all the recipes, or of those chosen: to start with, the ones that
// the list it was opened from was showing.
export function SpinWheel({ recipes, roomId }: { recipes: LibraryRecipe[]; roomId: string | null }) {
  const t = useT()
  const [filter, setFilter] = useState(() => lastLook(roomId).filter)
  const [spinning, setSpinning] = useState(false)
  const chosen = recipes.filter((recipe) => matches(recipe, filter))
  return (
    <>
      <RecipeFilterChips recipes={recipes} filter={filter} onChange={setFilter} disabled={spinning} className="mb-6" />
      {chosen.length > 0 ? (
        <Wheel key={JSON.stringify(filter)} recipes={chosen} spinning={spinning} setSpinning={setSpinning} />
      ) : (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          {t(recipes.length === 0 ? 'spin.empty' : 'filter.none')}
        </p>
      )}
    </>
  )
}

function Wheel({ recipes, spinning, setSpinning }: { recipes: LibraryRecipe[]; spinning: boolean; setSpinning: (spinning: boolean) => void }) {
  const t = useT()
  const [rotation, setRotation] = useState(0)
  const [winner, setWinner] = useState<LibraryRecipe | null>(null)
  const n = recipes.length
  const seg = 360 / n

  function spin() {
    if (spinning) return
    setSpinning(true)
    setWinner(null)
    const win = Math.floor(Math.random() * n)
    // Rotation (clockwise) that brings the winner's centre under the top pointer.
    const targetMod = (360 - (win + 0.5) * seg) % 360
    const currentMod = ((rotation % 360) + 360) % 360
    const delta = (targetMod - currentMod + 360) % 360
    setRotation(rotation + 360 * 6 + delta) // 6 full turns + land on the winner
    setTimeout(() => {
      setWinner(recipes[win])
      setSpinning(false)
    }, 4200)
  }

  // With many recipes the labels become an unreadable ring — hide them and let
  // the result card reveal the winner instead.
  const showLabels = n <= 12
  const fontSize = n <= 8 ? 9 : 7
  // How far it is across a slice, where its label is.
  const across = 2 * LABEL_R * Math.sin(Math.min(seg, 180) / 2 * Math.PI / 180)

  return (
    <div className="mx-auto max-w-sm space-y-6">
      {/* What turns is a square, whose unseen corners would reach over the button
          below, taking its taps, and past the edge of a phone's screen: the box
          round it cuts them off. */}
      <div className="relative mx-auto aspect-square w-full overflow-hidden">
        {/* fixed pointer at the top, pointing into the wheel */}
        <div
          className="absolute left-1/2 top-0 z-10 -translate-x-1/2"
          style={{ width: 0, height: 0, borderLeft: '11px solid transparent', borderRight: '11px solid transparent', borderTop: '18px solid var(--primary)' }}
          aria-hidden
        />
        {/* rotating wheel */}
        <div
          className="h-full w-full drop-shadow"
          style={{
            transform: `rotate(${rotation}deg)`,
            transition: spinning ? 'transform 4.2s cubic-bezier(0.17, 0.67, 0.12, 0.99)' : 'none',
          }}
        >
          <svg viewBox="0 0 220 220" className="h-full w-full">
            {n === 1 ? (
              <>
                <circle cx={CX} cy={CY} r={R} fill={`var(--${COLORS[0]})`} stroke="#fff" strokeWidth="1.5" />
                <text x={CX} y={CY + LABEL_R} fill={`var(--${COLORS[0]}-foreground)`} fontSize={fontSize} fontWeight={600} textAnchor="middle">
                  {fit(recipes[0].title, (across - 4) / fontSize)}
                </text>
              </>
            ) : (
              recipes.map((r, i) => {
                const start = i * seg
                const end = (i + 1) * seg
                const s = edge(start)
                const e = edge(end)
                const mid = (start + end) / 2
                const a = (mid * Math.PI) / 180
                const lx = CX + LABEL_R * Math.sin(a)
                const ly = CY - LABEL_R * Math.cos(a)
                const flip = mid > 90 && mid < 270
                return (
                  <g key={r.id}>
                    <path
                      d={`M ${CX} ${CY} L ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${R} ${R} 0 ${seg > 180 ? 1 : 0} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)} Z`}
                      fill={`var(--${COLORS[i % COLORS.length]})`}
                      stroke="#fff"
                      strokeWidth="1.5"
                    />
                    {showLabels && (
                      <text
                        x={lx}
                        y={ly}
                        fill={`var(--${COLORS[i % COLORS.length]}-foreground)`}
                        fontSize={fontSize}
                        fontWeight={600}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${flip ? mid + 180 : mid}, ${lx.toFixed(2)}, ${ly.toFixed(2)})`}
                      >
                        {fit(r.title, (across - 4) / fontSize)}
                      </text>
                    )}
                  </g>
                )
              })
            )}
            {/* hub */}
            <circle cx={CX} cy={CY} r="13" fill="#fff" stroke="var(--primary)" strokeWidth="2" />
          </svg>
        </div>
      </div>

      <div className="text-center">
        <Button type="button" onClick={spin} disabled={spinning} size="lg">
          {spinning ? t('spin.spinning') : winner ? t('spin.again') : t('spin.spin')}
        </Button>
      </div>

      {winner && !spinning && (
        <div className="rounded-2xl border border-secondary/30 bg-secondary/5 p-5 text-center">
          <p className="text-sm text-muted-foreground">{t('spin.result')}</p>
          <h2 className="mt-1 font-serif text-2xl text-primary">{winner.title}</h2>
          <div className="mt-3">
            <Button asChild><Link href={`/recipes/${winner.id}`}>{t('spin.view')}</Link></Button>
          </div>
        </div>
      )}
    </div>
  )
}

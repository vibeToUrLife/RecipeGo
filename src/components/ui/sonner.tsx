"use client"

import { useRef, type PointerEvent } from "react"
import { useTheme } from "next-themes"
import { toast, Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

// How far a finger may slip on a tap, and how long it then counts as pointing.
const SLIP_PX = 10
const POINTS_MS = 4000

// Browsers act as though a finger went on pointing at what it tapped, and the
// library keeps a notice for as long as it's pointed at: it stood over the very
// row that was wanted, however often that was tapped. So one that only says
// something goes at a tap, and the others aren't pointed at for long.
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()
  const touched = useRef<{ x: number; y: number } | null>(null)
  const points = useRef<ReturnType<typeof setTimeout>>(undefined)

  function down(e: PointerEvent) {
    touched.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY }
  }
  function up(e: PointerEvent) {
    const from = touched.current, notice = (e.target as Element).closest("[data-sonner-toast]")
    touched.current = null
    if (!from || !notice || Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLIP_PX) return
    const says = notice.querySelector("[data-title]")?.textContent
    for (const one of toast.getToasts()) if ("title" in one && one.title === says && !one.action) toast.dismiss(one.id)
    const list = notice.parentElement
    clearTimeout(points.current)
    points.current = setTimeout(() => list?.dispatchEvent(new MouseEvent("mouseout", { bubbles: true })), POINTS_MS)
  }
  // Cut off, by a call coming in, say, it's let go of too: the library doesn't see that.
  function cutOff(e: PointerEvent) {
    touched.current = null
    e.target.dispatchEvent(new window.PointerEvent("pointerup", { bubbles: true, pointerId: e.pointerId }))
  }

  return (
    <div className="contents" onPointerDown={down} onPointerUp={up} onPointerCancel={cutOff}>
      <Sonner
        theme={theme as ToasterProps["theme"]}
        className="toaster group print:hidden"
        icons={{
          success: (
            <CircleCheckIcon className="size-4" />
          ),
          info: (
            <InfoIcon className="size-4" />
          ),
          warning: (
            <TriangleAlertIcon className="size-4" />
          ),
          error: (
            <OctagonXIcon className="size-4" />
          ),
          loading: (
            <Loader2Icon className="size-4 animate-spin" />
          ),
        }}
        style={
          {
            "--normal-bg": "var(--primary)",
            "--normal-text": "var(--primary-foreground)",
            "--normal-border": "transparent",
            "--border-radius": "var(--radius-xl)",
          } as React.CSSProperties
        }
        toastOptions={{
          classNames: {
            toast: "cn-toast",
          },
        }}
        {...props}
      />
    </div>
  )
}

export { Toaster }

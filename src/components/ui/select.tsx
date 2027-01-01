import * as React from "react"

import { cn } from "@/lib/utils"

// A list to pick one thing from, the phone's or computer's own, in an Input's
// clothes. Its letters are as big as theirs: an iPhone zooms in on smaller ones.
function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "h-11 min-w-0 rounded-lg border border-input bg-background px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 mouse:h-8 mouse:px-2 mouse:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Select }

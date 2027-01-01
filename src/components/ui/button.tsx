import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import React from "react"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  // As round as it's high, and no rounder where its words take two lines.
  "group/button inline-flex shrink-0 items-center justify-center rounded-3xl font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:scale-97 motion-reduce:active:not-aria-[haspopup]:scale-100 disabled:pointer-events-none disabled:opacity-40 aria-invalid:ring-3 aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5 mouse:[&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary font-semibold text-primary-foreground hover:bg-[color-mix(in_srgb,var(--primary),var(--background)_18%)]",
        secondary: "bg-secondary text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
        ghost: "hover:bg-secondary aria-expanded:bg-secondary",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/15 focus-visible:ring-destructive/40 dark:bg-destructive/15 dark:hover:bg-destructive/20",
        link: "text-primary underline-offset-4 hover:underline",
      },
      // Each is 44px high for a finger, and its own size under a mouse.
      size: {
        default: "h-11 gap-2 px-4 text-base mouse:h-9 mouse:gap-1.5 mouse:px-3.5 mouse:text-sm",
        xs: "h-11 gap-1.5 px-3 text-sm mouse:h-7 mouse:gap-1 mouse:px-2.5 mouse:text-xs mouse:[&_svg:not([class*='size-'])]:size-3",
        sm: "h-11 gap-1.5 px-3.5 text-[0.9375rem] mouse:h-8 mouse:gap-1 mouse:px-3 mouse:text-[0.8125rem] mouse:[&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2 px-5 text-base mouse:h-10 mouse:gap-1.5 mouse:px-4 mouse:text-sm",
        icon: "size-11 text-base mouse:size-9 mouse:text-sm",
        "icon-sm": "size-11 text-base mouse:size-8 mouse:text-sm",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

// For one whose words go onto another line where the letters are big: it's as tall
// as they need, and no less than the others.
const GROWS = "h-auto min-h-11 max-w-full whitespace-normal mouse:h-auto mouse:min-h-9"

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const classNames = cn(buttonVariants({ variant, size, className }))

  // With asChild it's its one child, a link say, in a button's clothes: what's
  // given here goes on to that, where it hasn't its own.
  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<{ className?: string }>
    return React.cloneElement(child, {
      ...(props as object),
      ...child.props,
      className: cn(child.props.className, classNames),
    })
  }

  return (
    <ButtonPrimitive
      data-slot="button"
      className={classNames}
      {...props}
    >
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants, GROWS }

"use client"

import * as React from "react"
import { Select as SelectPrimitive } from "radix-ui"
import { Check, ChevronDown, ChevronUp } from "lucide"

import { AppIcon } from "@/components/ui/morph-icon"
import { Paper } from "@/components/ui/paper"
import { useInk, useInkScope } from "@/lib/ink/react"
import { inputRecipe } from "@/lib/ink/recipes/input-ink"
import { cn } from "@/lib/utils"

function Select({ ...props }: React.ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />
}

function SelectGroup({ ...props }: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />
}

function SelectValue({ ...props }: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />
}

function SelectTrigger({
  className,
  children,
  variant = "field",
  seed,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  variant?: "field" | "pill"
  seed?: string | number
}) {
  const { hostRef, hostProps, node } = useInk({
    recipe: inputRecipe,
    params: { disabled: !!props.disabled },
    kind: "field",
    seed,
    still: true,
  })

  if (variant === "pill") {
    return (
      <SelectPrimitive.Trigger
        data-slot="select-trigger"
        className={cn(
          "inline-flex items-center justify-between gap-1 rounded-[3px] px-2 py-0.5 font-mono-tabular text-xs font-bold border border-ink/25 shadow-2xs transition-[transform,opacity,background-color] duration-150 cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-marker/60 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      >
        <span className="truncate">{children}</span>
        <SelectPrimitive.Icon asChild>
          <AppIcon icon={ChevronDown} size={12} className="size-3 shrink-0 opacity-85" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
    )
  }

  return (
    <span
      data-slot="select-frame"
      data-ink-focus="within"
      ref={hostRef}
      {...hostProps}
      className={cn(
        "relative isolate flex h-9 w-full min-w-0 items-center font-sans text-xs text-(--ll-input-ink)",
        className
      )}
    >
      {node}
      <SelectPrimitive.Trigger
        data-slot="select-trigger"
        className="flex h-full w-full items-center justify-between gap-2 bg-transparent px-3 py-1 text-left text-[length:inherit] text-ink outline-none cursor-pointer disabled:cursor-not-allowed disabled:text-pencil-text"
        {...props}
      >
        <span className="truncate">{children}</span>
        <SelectPrimitive.Icon asChild>
          <AppIcon icon={ChevronDown} size={14} className="size-3.5 shrink-0 text-ink-soft" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
    </span>
  )
}

function SelectContent({
  className,
  children,
  position = "popper",
  sideOffset = 4,
  seed = "select-popover",
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content> & {
  seed?: string | number
}) {
  const scope = useInkScope()
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        position={position}
        sideOffset={sideOffset}
        {...scope}
        className={cn(
          "relative z-[80] max-h-64 min-w-[7.5rem] overflow-hidden font-sans",
          "data-[state=open]:animate-in data-[state=closed]:animate-out",
          "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          "data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
          "data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1",
          className
        )}
        {...props}
      >
        <Paper
          stock="slip"
          tilt={0}
          seed={seed}
          className="w-full overflow-hidden border border-ink/75 shadow-md"
        >
          <SelectPrimitive.ScrollUpButton className="flex cursor-default items-center justify-center py-0.5 text-ink-soft">
            <AppIcon icon={ChevronUp} size={12} className="size-3" />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport
            className={cn(
              "p-1",
              position === "popper" &&
                "w-full min-w-[var(--radix-select-trigger-width)]"
            )}
          >
            {children}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="flex cursor-default items-center justify-center py-0.5 text-ink-soft">
            <AppIcon icon={ChevronDown} size={12} className="size-3" />
          </SelectPrimitive.ScrollDownButton>
        </Paper>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex w-full cursor-pointer select-none items-center gap-2 rounded-[2px] py-1.5 pl-2.5 pr-7 text-xs font-medium text-ink outline-none transition-colors",
        "data-[highlighted]:bg-sticky-yellow/70 data-[highlighted]:text-ink",
        "data-[state=checked]:font-bold",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        <SelectPrimitive.ItemIndicator>
          <AppIcon icon={Check} size={12} className="size-3 text-marker" />
        </SelectPrimitive.ItemIndicator>
      </span>
    </SelectPrimitive.Item>
  )
}

export { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue }

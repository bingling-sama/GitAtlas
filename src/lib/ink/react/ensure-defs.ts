"use client"

import * as React from "react"

import { useInkContext } from "@/lib/ink/react/hooks"

export function useEnsureInkDefs(): void {
  const { hasProvider } = useInkContext()
  React.useLayoutEffect(() => {
    if (!hasProvider) {
      void import("@/lib/ink/react/defs").then((m) => m.ensureInkDefs())
    }
  }, [hasProvider])
}

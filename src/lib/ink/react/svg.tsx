import * as React from "react"

import { inkViewBox } from "@/lib/ink/builder"
import type { Frame } from "@/lib/ink/react/cache"

const InkLayer = React.memo(function InkLayer({ name, html }: { name: string; html: string }) {
  const inner = React.useMemo(() => ({ __html: html }), [html])
  return <g data-layer={name} suppressHydrationWarning dangerouslySetInnerHTML={inner} />
})

export const InkSvg = React.memo(function InkSvg({ kind, frame, still, ref }: { kind: string; frame: Frame | null; still?: boolean; ref?: React.Ref<SVGSVGElement> }) {
  const pad = frame?.pad ?? 0
  return (
    <svg
      ref={ref}
      data-ink={kind}
      data-still={still ? "" : undefined}
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute"
      viewBox={frame ? inkViewBox(frame) : undefined}
      preserveAspectRatio="none"
      style={{
        position: "absolute",
        pointerEvents: "none",
        left: -pad,
        top: -pad,
        width: `calc(100% + ${2 * pad}px)`,
        height: `calc(100% + ${2 * pad}px)`,
        overflow: "visible",
        zIndex: -1,
      }}
    >
      {frame?.layers.map((name) => (
        <InkLayer key={name} name={name} html={frame.parts[name] ?? ""} />
      ))}
    </svg>
  )
})

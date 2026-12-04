import * as React from "react"
import { cn } from "@/lib/utils"

// Skeleton: block placeholder dùng khi Suspense fallback hoặc data chưa load xong.

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "rounded-sm bg-muted motion-safe:animate-pulse",
        className,
      )}
      {...props}
    />
  )
}

export { Skeleton }

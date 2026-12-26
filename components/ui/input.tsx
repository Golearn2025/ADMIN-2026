import * as React from "react"
import { Calendar } from "lucide-react"

import { cn } from "@/lib/utils"

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>

const DATE_INPUT_TYPES = new Set(["date", "datetime-local", "month", "time", "week"])

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, disabled, ...props }, ref) => {
    const innerRef = React.useRef<HTMLInputElement>(null)
    const isDateType = DATE_INPUT_TYPES.has(type || "")

    React.useImperativeHandle(ref, () => innerRef.current as HTMLInputElement)

    const input = (
      <input
        type={type}
        disabled={disabled}
        className={cn(
          "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          isDateType &&
            "pr-10 [color-scheme:dark] [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0",
          className
        )}
        ref={innerRef}
        {...props}
        lang={isDateType ? "en-GB" : props.lang}
      />
    )

    if (!isDateType) return input

    return (
      <div className="relative w-full">
        {input}
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label="Open calendar"
          onClick={() => {
            const el = innerRef.current
            if (!el || disabled) return
            try {
              el.showPicker?.()
            } catch {
              el.focus()
              el.click()
            }
          }}
          className="absolute right-1.5 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md bg-primary/15 text-primary hover:bg-primary/25 disabled:pointer-events-none"
        >
          <Calendar className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>
    )
  }
)
Input.displayName = "Input"

export { Input }

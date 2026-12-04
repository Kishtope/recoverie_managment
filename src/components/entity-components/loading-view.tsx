import { cn } from "@/lib/utils"
import { Spinner } from "../ui/spinner"

interface LoadingViewProps{
    message?: string,
    className?: string,
}

/**
 * @component LoadingView
 * @description Centered loader (spinning icon + text) shown in place of content while data loads.
 * @param {string} [props.message] Loading text; defaults to "Loading…".
 * @param {string} [props.className] Extra classes, e.g. a min height or padding for in-card use.
 */
export const LoadingView = ({
    message = "Loading…",
    className,
} : LoadingViewProps)=> {
    return (
        <div role="status" aria-live="polite" className={cn("flex justify-center items-center h-full flex-1 flex-col gap-y-3 py-8", className)}>
            <Spinner className="text-primary size-6" aria-label={message} />

            <p className="text-sm font-medium text-muted-foreground">{message}</p>
        </div>
    )
}

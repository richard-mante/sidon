import * as React from "react";
import { ScrollArea as ScrollAreaPrimitive } from "@animate-ui/react/primitives/radix-ui";
import { cn } from "@/lib/utils";

const ScrollArea = ScrollAreaPrimitive.Root;

function ScrollBar({ className, orientation = "vertical", ...props }: React.ComponentProps<typeof ScrollAreaPrimitive.Scrollbar>) {
  return <ScrollAreaPrimitive.Scrollbar orientation={orientation} className={cn("flex touch-none select-none p-0.5 transition-colors", orientation === "vertical" ? "h-full w-2.5 border-l border-l-transparent" : "h-2.5 flex-col border-t border-t-transparent", className)} {...props}><ScrollAreaPrimitive.Thumb className="relative flex-1 rounded-full bg-border" /></ScrollAreaPrimitive.Scrollbar>;
}

export { ScrollArea, ScrollBar };

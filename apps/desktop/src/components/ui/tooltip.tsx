import * as React from "react";
import { Tooltip as Primitive } from "@animate-ui/react/primitives/base-ui/tooltip";
import { cn } from "@/lib/utils";

const TooltipProvider = Primitive.Provider;
const Tooltip = Primitive.Root;
const TooltipTrigger = Primitive.Trigger;

function TooltipContent({ className, sideOffset = 6, ...props }: React.ComponentProps<typeof Primitive.Popup> & { sideOffset?: number }) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner sideOffset={sideOffset}>
        <Primitive.Popup className={cn("z-[100] overflow-hidden rounded-md border border-border bg-popover px-3 py-1.5 text-xs text-popover-foreground shadow-xl outline-none     ", className)} {...props} />
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };

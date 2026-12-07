import * as React from "react";
import { Popover as Primitive } from "@animate-ui/react/primitives/base-ui/popover";
import { cn } from "@/lib/utils";

const Popover = Primitive.Root;
const PopoverTrigger = Primitive.Trigger;

function PopoverContent({ className, align = "center", sideOffset = 6, ...props }: React.ComponentProps<typeof Primitive.Popup> & { align?: "start" | "center" | "end"; sideOffset?: number }) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner align={align} sideOffset={sideOffset}>
        <Primitive.Popup className={cn("z-50 w-80 rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-2xl outline-none      ", className)} {...props} />
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

export { Popover, PopoverContent, PopoverTrigger };

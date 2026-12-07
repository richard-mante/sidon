import * as React from "react";
import { Checkbox as Primitive } from "@animate-ui/react/primitives/base-ui/checkbox";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tick01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

function Checkbox({ className, ...props }: React.ComponentProps<typeof Primitive.Root>) {
  return (
    <Primitive.Root
      className={cn("peer inline-grid size-4 shrink-0 place-items-center rounded-[4px] border border-input bg-background shadow-sm outline-none transition-colors motion-reduce:transition-none data-[checked]:border-primary data-[checked]:bg-primary data-[checked]:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring/30 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50", className)}
      {...props}
    >
      <Primitive.Indicator className="grid place-items-center text-current">
        <HugeiconsIcon icon={Tick01Icon} size={14} strokeWidth={2} />
      </Primitive.Indicator>
    </Primitive.Root>
  );
}

export { Checkbox };

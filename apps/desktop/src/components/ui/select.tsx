import * as React from "react";
import { Select as Primitive } from "@animate-ui/react/primitives/base-ui/select";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, Tick01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

const Select = Primitive.Root;
const SelectGroup = Primitive.Group;
const SelectValue = Primitive.Value;

function SelectTrigger({ className, children, ...props }: React.ComponentProps<typeof Primitive.Trigger>) {
  return <Primitive.Trigger className={cn("flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/20 data-[placeholder]:text-muted-foreground", className)} {...props}>{children}<Primitive.Icon aria-hidden="true"><HugeiconsIcon icon={ArrowDown01Icon} size={15} strokeWidth={1.7} /></Primitive.Icon></Primitive.Trigger>;
}

function SelectContent({ className, children, sideOffset = 6 }: { className?: string; children: React.ReactNode; sideOffset?: number }) {
  return <Primitive.Portal><Primitive.Positioner sideOffset={sideOffset} side="bottom" align="start" alignItemWithTrigger={false}><Primitive.Popup className={cn("z-50 max-h-80 min-w-32 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-2xl outline-none      ", className)}><Primitive.List className="p-1">{children}</Primitive.List></Primitive.Popup></Primitive.Positioner></Primitive.Portal>;
}

function SelectItem({ className, children, ...props }: React.ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item className={cn("relative flex w-full cursor-default select-none items-center rounded-md py-2 pl-8 pr-2 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-40", className)} {...props}><Primitive.ItemText>{children}</Primitive.ItemText><Primitive.ItemIndicator className="absolute left-2 inline-flex items-center"><HugeiconsIcon icon={Tick01Icon} size={14} strokeWidth={1.8} /></Primitive.ItemIndicator></Primitive.Item>;
}

function SelectLabel({ className, ...props }: React.ComponentProps<typeof Primitive.GroupLabel>) {
  return <Primitive.GroupLabel className={cn("px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground", className)} {...props} />;
}

function SelectSeparator({ className, ...props }: React.ComponentProps<typeof Primitive.Separator>) {
  return <Primitive.Separator className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />;
}

export { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue };

import * as React from "react";
import { Menu as Primitive } from "@animate-ui/react/primitives/base-ui/menu";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tick01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

const DropdownMenu = Primitive.Root;
const DropdownMenuTrigger = Primitive.Trigger;
const DropdownMenuGroup = Primitive.Group;
const DropdownMenuPortal = Primitive.Portal;
const DropdownMenuSub = Primitive.SubmenuRoot;
const DropdownMenuRadioGroup = Primitive.RadioGroup;

function DropdownMenuContent({ className, sideOffset = 6, children, ...props }: React.ComponentProps<typeof Primitive.Popup> & { sideOffset?: number }) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner sideOffset={sideOffset}>
        <Primitive.Popup className={cn("z-50 min-w-40 overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-2xl outline-none      ", className)} {...props}>
          <Primitive.List>{children}</Primitive.List>
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

function DropdownMenuItem({ className, ...props }: React.ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item className={cn("relative flex cursor-default select-none items-center rounded-md px-2.5 py-2 text-xs outline-none transition-colors data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-40", className)} {...props} />;
}

function DropdownMenuLabel({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground", className)} {...props} />;
}

function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof Primitive.Separator>) {
  return <Primitive.Separator className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />;
}

function DropdownMenuCheckboxItem({ className, children, ...props }: React.ComponentProps<typeof Primitive.CheckboxItem>) {
  return <Primitive.CheckboxItem className={cn("relative flex cursor-default select-none items-center rounded-md py-2 pl-8 pr-2.5 text-xs outline-none data-[highlighted]:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-40", className)} {...props}><Primitive.CheckboxItemIndicator className="absolute left-2 inline-flex items-center"><HugeiconsIcon icon={Tick01Icon} size={14} /></Primitive.CheckboxItemIndicator>{children}</Primitive.CheckboxItem>;
}

function DropdownMenuRadioItem({ className, children, ...props }: React.ComponentProps<typeof Primitive.RadioItem>) {
  return <Primitive.RadioItem className={cn("relative flex cursor-default select-none items-center rounded-md py-2 pl-8 pr-2.5 text-xs outline-none data-[highlighted]:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-40", className)} {...props}><Primitive.RadioItemIndicator className="absolute left-2 inline-flex items-center"><span aria-hidden="true" className="size-1.5 rounded-full bg-current" /></Primitive.RadioItemIndicator>{children}</Primitive.RadioItem>;
}

export { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuPortal, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuTrigger };

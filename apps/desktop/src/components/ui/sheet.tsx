import * as React from "react";
import { Dialog as Primitive } from "@animate-ui/react/primitives/base-ui/dialog";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

const Sheet = Primitive.Root;
const SheetTrigger = Primitive.Trigger;
const SheetClose = Primitive.Close;

function SheetContent({ className, children, side = "right", ...props }: React.ComponentProps<typeof Primitive.Popup> & { side?: "right" | "left" }) {
  return (
    <Primitive.Portal>
      <Primitive.Backdrop className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm     " />
      <Primitive.Viewport className={cn("fixed inset-0 z-50 flex overflow-hidden", side === "right" ? "justify-end" : "justify-start")}>
        <Primitive.Popup
          data-side={side}
          className={cn(
            "pointer-events-auto relative flex h-dvh w-[min(30rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] flex-col border border-border bg-card text-card-foreground shadow-2xl outline-none     ",
            side === "right"
              ? "rounded-l-2xl border-l  "
              : "rounded-r-2xl border-r  ",
            className
          )}
          {...props}
        >
          <Primitive.Close aria-label="Close drawer" className="absolute right-6 top-5 z-10 grid size-9 place-items-center rounded-md border border-border bg-background/80 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30">
            <HugeiconsIcon icon={Cancel01Icon} size={17} strokeWidth={1.7} />
          </Primitive.Close>
          {children}
        </Primitive.Popup>
      </Primitive.Viewport>
    </Primitive.Portal>
  );
}

function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5 border-b border-border px-7 py-6", className)} {...props} />;
}

function SheetBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("min-h-0 flex-1 overflow-y-auto px-7 py-6", className)} {...props} />;
}

function SheetFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("mt-auto flex items-center justify-end gap-2 border-t border-border px-7 py-5", className)} {...props} />;
}

const SheetTitle = Primitive.Title;
const SheetDescription = Primitive.Description;

export { Sheet, SheetBody, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger };

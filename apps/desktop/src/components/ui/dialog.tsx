import * as React from "react";
import { Dialog as Primitive } from "@animate-ui/react/primitives/base-ui/dialog";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";

const Dialog = Primitive.Root;
const DialogTrigger = Primitive.Trigger;
const DialogClose = Primitive.Close;

function DialogContent({ className, children, ...props }: React.ComponentProps<typeof Primitive.Popup>) {
  return (
    <Primitive.Portal>
      <Primitive.Backdrop className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm     " />
      <Primitive.Viewport className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
        <Primitive.Popup className={cn("pointer-events-auto relative grid w-full max-w-lg gap-5 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl outline-none      ", className)} {...props}>
          <Primitive.Close aria-label="Close dialog" className="absolute right-4 top-4 grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30">
            <HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={1.7} />
          </Primitive.Close>
          {children}
        </Primitive.Popup>
      </Primitive.Viewport>
    </Primitive.Portal>
  );
}

function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5", className)} {...props} />;
}

function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />;
}

const DialogTitle = Primitive.Title;
const DialogDescription = Primitive.Description;

export { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger };

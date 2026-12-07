import * as React from "react";
import { AlertDialog as Primitive } from "@animate-ui/react/primitives/base-ui/alert-dialog";
import { cn } from "@/lib/utils";

const AlertDialog = Primitive.Root;
const AlertDialogTrigger = Primitive.Trigger;
const AlertDialogCancel = Primitive.Close;
const AlertDialogAction = Primitive.Close;

function AlertDialogContent({ className, ...props }: React.ComponentProps<typeof Primitive.Popup>) {
  return (
    <Primitive.Portal>
      <Primitive.Backdrop className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm     " />
      <Primitive.Viewport className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4">
        <Primitive.Popup className={cn("pointer-events-auto grid w-full max-w-md gap-4 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl outline-none      ", className)} {...props} />
      </Primitive.Viewport>
    </Primitive.Portal>
  );
}

function AlertDialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5", className)} {...props} />;
}

function AlertDialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />;
}

const AlertDialogTitle = Primitive.Title;
const AlertDialogDescription = Primitive.Description;

export { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger };

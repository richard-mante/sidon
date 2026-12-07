import * as React from "react";
import { Switch as Primitive } from "@animate-ui/react/primitives/base-ui/switch";
import { cn } from "@/lib/utils";

function Switch({ className, ...props }: React.ComponentProps<typeof Primitive.Root>) {
  return <Primitive.Root className={cn("peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-input shadow-sm transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 data-[checked]:bg-primary data-[unchecked]:bg-input data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50", className)} {...props}><Primitive.Thumb className="pointer-events-none block size-4 rounded-full bg-background shadow-lg ring-0 transition-transform motion-reduce:transition-none data-[checked]:translate-x-4 data-[unchecked]:translate-x-0" /></Primitive.Root>;
}

export { Switch };

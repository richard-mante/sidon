import * as React from "react";
import { Tabs as Primitive } from "@animate-ui/react/primitives/base-ui/tabs";
import { cn } from "@/lib/utils";

const Tabs = Primitive.Root;

function TabsList({ className, ...props }: React.ComponentProps<typeof Primitive.List>) {
  return <Primitive.List className={cn("inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-muted/60 p-1 text-muted-foreground", className)} {...props} />;
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof Primitive.Tab>) {
  return <Primitive.Tab className={cn("inline-flex items-center justify-center rounded-md px-3 py-1.5 text-xs font-medium outline-none transition-colors motion-reduce:transition-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50 data-[active]:bg-card data-[active]:text-foreground data-[active]:shadow-sm", className)} {...props} />;
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof Primitive.Panel>) {
  return <Primitive.Panel className={cn("mt-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/30", className)} {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };

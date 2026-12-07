import * as React from "react";
import { Separator as Primitive } from "@base-ui/react/separator";
import { cn } from "@/lib/utils";

type SeparatorProps = React.ComponentProps<typeof Primitive> & { decorative?: boolean };

function Separator({ className, orientation = "horizontal", decorative = true, ...props }: SeparatorProps) {
  return <Primitive orientation={orientation} role={decorative ? "presentation" : "separator"} className={cn("shrink-0 bg-border", orientation === "horizontal" ? "h-px w-full" : "h-full w-px", className)} {...props} />;
}

export { Separator };

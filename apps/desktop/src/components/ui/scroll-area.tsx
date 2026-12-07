import * as React from "react";
import { ScrollArea as Primitive } from "@base-ui/react/scroll-area";
import { cn } from "@/lib/utils";

type ScrollBarProps = React.ComponentProps<typeof Primitive.Scrollbar>;

function ScrollBar({ className, orientation = "vertical", ...props }: ScrollBarProps) {
  return <Primitive.Scrollbar orientation={orientation} className={cn("flex touch-none select-none p-0.5 transition-colors data-[orientation=vertical]:h-full data-[orientation=vertical]:w-2.5 data-[orientation=horizontal]:h-2.5 data-[orientation=horizontal]:flex-col", className)} {...props}><Primitive.Thumb className="relative flex-1 rounded-full bg-border" /></Primitive.Scrollbar>;
}

function ScrollArea({ className, children, ...props }: React.ComponentProps<typeof Primitive.Root>) {
  const nodes = React.Children.toArray(children);
  const scrollbars = nodes.filter(node => React.isValidElement(node) && node.type === ScrollBar);
  const content = nodes.filter(node => !(React.isValidElement(node) && node.type === ScrollBar));
  return (
    <Primitive.Root className={cn("relative overflow-hidden", className)} {...props}>
      <Primitive.Viewport className="size-full overflow-auto">
        <Primitive.Content>{content}</Primitive.Content>
      </Primitive.Viewport>
      {scrollbars}
    </Primitive.Root>
  );
}

export { ScrollArea, ScrollBar };

import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn("relative flex w-full touch-none items-center select-none data-[disabled]:opacity-45", className)}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-[4px] w-full grow overflow-hidden rounded-full bg-white/[0.08]">
      <SliderPrimitive.Range className="absolute h-full rounded-full bg-gradient-to-r from-[#2bd964] to-primary" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb className="block h-[15px] w-[15px] rounded-full border-[3px] border-[#07100a] bg-primary shadow-[0_0_0_1px_rgba(110,242,138,0.6),0_0_16px_rgba(110,242,138,0.45)] transition-transform duration-150 outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none" />
  </SliderPrimitive.Root>
));
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };

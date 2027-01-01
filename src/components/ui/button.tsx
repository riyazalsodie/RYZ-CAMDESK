import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-[13px] font-medium transition-all duration-200 outline-none select-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 active:scale-[0.98]",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-[#04130a] font-semibold shadow-[0_0_24px_-6px_rgba(110,242,138,0.55),inset_0_1px_0_rgba(255,255,255,0.35)] hover:bg-[#84f69c] hover:shadow-[0_0_30px_-4px_rgba(110,242,138,0.65)]",
        secondary:
          "bg-white/[0.055] text-foreground border border-white/[0.07] hover:bg-white/[0.09] hover:border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]",
        outline:
          "border border-white/[0.1] bg-transparent text-foreground hover:bg-white/[0.05] hover:border-white/[0.16]",
        ghost: "text-muted-foreground hover:bg-white/[0.055] hover:text-foreground",
        destructive:
          "bg-red-500/10 text-red-300 border border-red-500/20 hover:bg-red-500/18 hover:text-red-200",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 [&_svg]:size-4",
        sm: "h-8 rounded-lg px-3 text-xs [&_svg]:size-3.5",
        lg: "h-11 rounded-[14px] px-5 text-sm [&_svg]:size-4",
        icon: "h-9 w-9 [&_svg]:size-4",
        "icon-sm": "h-8 w-8 rounded-lg [&_svg]:size-4",
        "icon-lg": "h-11 w-11 rounded-xl [&_svg]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };

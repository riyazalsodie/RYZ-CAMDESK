import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors",
  {
    variants: {
      variant: {
        default: "border-primary/25 bg-primary/10 text-primary",
        secondary: "border-white/[0.08] bg-white/[0.05] text-muted-foreground",
        outline: "border-white/[0.12] text-foreground",
        warn: "border-amber-400/25 bg-amber-400/10 text-amber-300",
        danger: "border-red-400/25 bg-red-400/10 text-red-300",
        live: "border-transparent bg-primary text-[#04130a] shadow-[0_0_16px_-2px_rgba(110,242,138,0.5)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

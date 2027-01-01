import { useId } from "react";
import { cn } from "@/lib/utils";

export function CamDeskMark({ size = 28, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${id}`} x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#15241a" />
          <stop offset="1" stopColor="#07100a" />
        </linearGradient>
        <linearGradient id={`edge-${id}`} x1="5" y1="3" x2="31" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#B8F35A" />
          <stop offset="0.5" stopColor="#5FE986" />
          <stop offset="1" stopColor="#18B866" />
        </linearGradient>
        <linearGradient id={`arc-${id}`} x1="9" y1="8" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D7FF9E" />
          <stop offset="0.45" stopColor="#6EF28A" />
          <stop offset="1" stopColor="#1FD17B" />
        </linearGradient>
        <filter id={`glow-${id}`} x="2" y="2" width="32" height="32" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
      </defs>
      <rect x="1.25" y="1.25" width="33.5" height="33.5" rx="10.5" fill={`url(#bg-${id})`} />
      <rect
        x="1.75"
        y="1.75"
        width="32.5"
        height="32.5"
        rx="10"
        stroke={`url(#edge-${id})`}
        strokeOpacity="0.5"
        strokeWidth="1"
      />
      <path
        d="M23.8 10.8C22 9.05 19.6 8 16.95 8 11.45 8 7 12.05 7 17.1c0 5.05 4.45 9.1 9.95 9.1 2.65 0 5.05-1.05 6.85-2.8"
        stroke={`url(#arc-${id})`}
        strokeWidth="4.9"
        strokeLinecap="round"
        opacity="0.32"
        filter={`url(#glow-${id})`}
      />
      <path
        d="M23.8 10.8C22 9.05 19.6 8 16.95 8 11.45 8 7 12.05 7 17.1c0 5.05 4.45 9.1 9.95 9.1 2.65 0 5.05-1.05 6.85-2.8"
        stroke={`url(#arc-${id})`}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <circle cx="17.1" cy="17.1" r="3.15" fill={`url(#arc-${id})`} />
      <circle cx="17.9" cy="16.3" r="1.05" fill="#EDFFD8" fillOpacity="0.9" />
      <circle cx="24.6" cy="17.1" r="1.85" fill="#B8F35A" />
      <circle cx="24.6" cy="17.1" r="3.4" fill="#B8F35A" fillOpacity="0.2" />
    </svg>
  );
}

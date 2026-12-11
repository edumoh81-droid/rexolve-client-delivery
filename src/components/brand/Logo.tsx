import logo from "@/assets/rexolve-drop-logo.webp.asset.json";
import { cn } from "@/lib/utils";

/** The wordmark is white, so it only sits on ink (dark) surfaces. */
export function Logo({ className }: { className?: string }) {
  return (
    <img
      src={logo.url}
      alt="Rexolve Drop"
      width={1637}
      height={604}
      className={cn("h-8 w-auto select-none", className)}
      draggable={false}
    />
  );
}

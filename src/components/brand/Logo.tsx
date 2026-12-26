import logo from "@/assets/rexolve-drop-logo.png.png";
import { cn } from "@/lib/utils";

/** The logo is white, so it only sits on ink (dark) surfaces. */
export function Logo({ className }: { className?: string }) {
  return (
    <img
      src={logo}
      alt="Rexolve Drop"
      width={1293}
      height={1216}
      className={cn("h-8 w-auto select-none", className)}
      draggable={false}
    />
  );
}

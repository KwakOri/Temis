import { cn } from "@/lib/utils";

export default function LegacyChip({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800",
        className,
      )}
    >
      레거시
    </span>
  );
}

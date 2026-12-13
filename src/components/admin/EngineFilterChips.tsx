"use client";

import { cva } from "class-variance-authority";

export const engineChipStyle = cva(
  "rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
  {
    variants: {
      active: {
        true: "border-primary bg-primary text-white",
        false: "border-gray-200 bg-white text-gray-600 hover:bg-gray-50",
      },
    },
  },
);

/** 템플릿 관리·판매 관리에서 함께 쓰는 전체/에디터/레거시 칩. */
export default function EngineFilterChips<T extends string>({
  label = "템플릿 버전",
  items,
  value,
  onChange,
}: {
  label?: string;
  items: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-2"
    >
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={value === item.value}
          className={engineChipStyle({ active: value === item.value })}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

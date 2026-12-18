import React from "react";

import { cn } from "@/lib/utils";
import {
  studioRuntimeFocusRingClass,
  studioRuntimeLabelClass,
} from "./studio-runtime-ui";

export interface StudioRuntimeIconPickerOption {
  value: string;
  label: string;
  /** 옵션에 그림이 없으면 글자만 보인다. */
  src?: string;
}

interface StudioRuntimeIconPickerProps {
  label: string;
  hideLabel?: boolean;
  value: string;
  options: StudioRuntimeIconPickerOption[];
  onValueChange: (value: string) => void;
}

/**
 * 그림이 달린 선택 입력. 옵션을 그림 칸으로 늘어놓고 눌러서 고른다.
 *
 * 드롭다운은 글자만 보여서, 게임·노래처럼 아이콘을 고르는 자리에서는 무엇이
 * 그려질지 알 수 없다. 칸마다 옵션 이름을 함께 적어 그림만으로 헷갈리지 않게 한다.
 */
export function StudioRuntimeIconPicker({
  label,
  hideLabel,
  value,
  options,
  onValueChange,
}: StudioRuntimeIconPickerProps) {
  return (
    <div className="grid gap-1.5">
      <span className={cn(studioRuntimeLabelClass, hideLabel && "sr-only")}>
        {label}
      </span>
      <div
        aria-label={label}
        className="grid grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-1.5"
        role="radiogroup"
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              aria-checked={selected}
              className={cn(
                "grid min-w-0 justify-items-center gap-1 rounded-xl border p-1.5 transition",
                selected
                  ? "border-[var(--runtime-primary)] bg-[var(--runtime-input-hover)]"
                  : "border-[var(--runtime-border)] bg-[var(--runtime-input-bg)] hover:bg-[var(--runtime-input-hover)]",
                studioRuntimeFocusRingClass,
              )}
              key={option.value}
              role="radio"
              title={option.label}
              type="button"
              onClick={() => onValueChange(option.value)}
            >
              <span className="flex h-10 w-10 items-center justify-center">
                {option.src ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Template asset URLs come from the template document.
                  <img
                    alt=""
                    className="max-h-full max-w-full object-contain"
                    draggable={false}
                    src={option.src}
                  />
                ) : null}
              </span>
              <span
                className={cn(
                  "w-full truncate text-center text-[10px] font-bold",
                  selected
                    ? "text-[var(--runtime-fg)]"
                    : "text-[var(--runtime-fg-muted)]",
                )}
              >
                {option.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

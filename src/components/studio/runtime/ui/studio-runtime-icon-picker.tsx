import { ChevronLeft, ChevronRight } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";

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

/** 한 줄에 보이는 칸 수. 넘치면 좌우로 넘긴다. */
const VISIBLE_COUNT = 4;
/** 칸 사이 간격(px). 칸 너비 계산에도 쓴다. */
const GAP_PX = 20;

/**
 * 그림이 달린 선택 입력. 옵션을 그림 칸으로 한 줄에 늘어놓고 눌러서 고른다.
 *
 * 드롭다운은 글자만 보여서, 게임·노래처럼 아이콘을 고르는 자리에서는 무엇이
 * 그려질지 알 수 없다. 칸이 네 개를 넘으면 좌우로 넘기고, 마우스로는 양옆
 * 화살표로 넘긴다. 고른 칸은 다른 켜짐 표시와 같은 주황으로 칠한다.
 */
export function StudioRuntimeIconPicker({
  label,
  hideLabel,
  value,
  options,
  onValueChange,
}: StudioRuntimeIconPickerProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const updateEdges = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const maxScroll = scroller.scrollWidth - scroller.clientWidth;
    setEdges({
      start: scroller.scrollLeft <= 1,
      end: scroller.scrollLeft >= maxScroll - 1,
    });
  }, []);

  useEffect(() => {
    updateEdges();
    const scroller = scrollerRef.current;
    if (!scroller || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateEdges);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [options.length, updateEdges]);

  // 고른 칸이 가려져 있으면 보이는 곳으로 옮긴다.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const selected = scroller?.querySelector<HTMLElement>(
      '[aria-checked="true"]',
    );
    if (!scroller || !selected) return;
    const left = selected.offsetLeft;
    const right = left + selected.offsetWidth;
    if (
      left < scroller.scrollLeft ||
      right > scroller.scrollLeft + scroller.clientWidth
    )
      scroller.scrollLeft = left;
  }, [value]);

  const page = (direction: -1 | 1) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollBy({
      left: direction * (scroller.clientWidth + GAP_PX),
      behavior: "smooth",
    });
  };

  const overflowing = options.length > VISIBLE_COUNT;
  const arrowClass = cn(
    "flex h-full w-6 shrink-0 items-center justify-center rounded-lg text-[var(--runtime-fg-muted)] transition hover:text-[var(--runtime-primary)] disabled:pointer-events-none disabled:opacity-30",
    studioRuntimeFocusRingClass,
  );

  return (
    <div className="grid gap-1.5">
      <span className={cn(studioRuntimeLabelClass, hideLabel && "sr-only")}>
        {label}
      </span>
      <div className="flex min-w-0 items-stretch gap-1">
        {overflowing ? (
          <button
            aria-label={`${label} 이전`}
            className={arrowClass}
            disabled={edges.start}
            type="button"
            onClick={() => page(-1)}
          >
            <ChevronLeft size={16} />
          </button>
        ) : null}
        <div
          aria-label={label}
          className="relative flex min-w-0 flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          ref={scrollerRef}
          role="radiogroup"
          style={{ gap: GAP_PX }}
          onScroll={updateEdges}
        >
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <button
                aria-checked={selected}
                className={cn(
                  "grid min-w-0 shrink-0 snap-start justify-items-center gap-1 rounded-xl border-2 p-1 transition",
                  selected
                    ? "border-[var(--runtime-primary)] bg-[var(--runtime-primary)] text-white"
                    : "border-[var(--runtime-border)] bg-[var(--runtime-input-bg)] text-[var(--runtime-fg-muted)] hover:border-[var(--runtime-primary)]",
                  studioRuntimeFocusRingClass,
                )}
                key={option.value}
                role="radio"
                style={{
                  width: `calc((100% - ${GAP_PX * (VISIBLE_COUNT - 1)}px) / ${VISIBLE_COUNT})`,
                }}
                title={option.label}
                type="button"
                onClick={() => onValueChange(option.value)}
              >
                <span className="flex aspect-square w-full items-center justify-center rounded-lg bg-white p-1">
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
                <span className="w-full truncate text-center text-[10px] font-bold">
                  {option.label}
                </span>
              </button>
            );
          })}
        </div>
        {overflowing ? (
          <button
            aria-label={`${label} 다음`}
            className={arrowClass}
            disabled={edges.end}
            type="button"
            onClick={() => page(1)}
          >
            <ChevronRight size={16} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

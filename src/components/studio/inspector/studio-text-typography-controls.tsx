"use client";
import React from "react";
import type {
  StudioStyleRecord,
  StudioTemplateDocument,
} from "@/types/template-studio";
import {
  getStudioTextAlignment,
  getStudioTextVerticalAlignment,
  type StudioTextAlignment,
} from "@/utils/template-studio/object-style";
import {
  getStudioTextWrapMode,
  STUDIO_TEXT_WRAP_MODE_STYLE_KEY,
} from "@/utils/template-studio/text-wrap";
import {
  getStudioFontWeightOptions,
  resolveStudioFontFamily,
} from "@/utils/template-studio/web-fonts";
import {
  StudioFontWeightField,
  StudioLineBreakField,
  StudioNumberField,
  StudioTextAlignmentField,
  StudioTextVerticalAlignmentField,
} from "./studio-inspector-fields";
import { StudioHexColorPicker } from "./studio-hex-color-picker";

/**
 * 자간을 px 숫자로 읽는다.
 *
 * 문서에는 숫자(px)뿐 아니라 `"-0.1em"`, `"2px"` 같은 CSS 글자가 들어 있을 수 있다.
 * em은 글자 크기를 곱해 px로 바꿔 보여준다. 입력 칸에서 고치면 px 숫자로 저장된다.
 */
export const getStudioLetterSpacingPx = (style: StudioStyleRecord): number => {
  const value = style.letterSpacing;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;
  const trimmed = value.trim();
  const parsed = Number.parseFloat(trimmed);
  if (!Number.isFinite(parsed)) return 0;
  if (trimmed.endsWith("em") && !trimmed.endsWith("rem")) {
    const fontSize = Number(style.fontSize ?? 16);
    const px = parsed * (Number.isFinite(fontSize) ? fontSize : 16);
    return Math.round(px * 100) / 100;
  }
  return trimmed.endsWith("px") || /^-?[\d.]+$/.test(trimmed) ? parsed : 0;
};

export function StudioTextTypographyControls({
  document,
  style,
  fontFamilies,
  flexibleText,
  defaultLineHeight = 1.2,
  colorLabel,
  onUpdateStyle,
  onUpdateTextAlignment,
}: {
  document: StudioTemplateDocument;
  style: StudioStyleRecord;
  fontFamilies: string[];
  flexibleText: boolean;
  defaultLineHeight?: number;
  colorLabel: string;
  onUpdateStyle: (key: string, value: string | number | undefined) => void;
  onUpdateTextAlignment: (value: StudioTextAlignment) => void;
}) {
  const fontFamily =
    typeof style.fontFamily === "string" ? style.fontFamily.trim() : "";
  const options = Array.from(
    new Set([...fontFamilies, ...(fontFamily ? [fontFamily] : [])]),
  );
  return (
    <div className="grid gap-2">
      <label className="grid gap-1.5 text-[11px] font-semibold text-[var(--fg2)]">
        <span>Font</span>
        <select
          className="h-8 rounded-lg border border-[var(--field-border)] bg-[var(--field)] px-2 text-xs font-medium text-[var(--fg)] outline-none focus:border-[var(--accent)]"
          value={fontFamily}
          onChange={(event) =>
            onUpdateStyle("fontFamily", event.currentTarget.value || undefined)
          }
        >
          <option value="">none</option>
          {options.map((candidate) => (
            <option key={candidate} value={candidate}>
              {candidate}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-[1.3fr_1fr] gap-2">
        <StudioNumberField
          label="Size"
          value={Number(style.fontSize ?? 16)}
          onChange={(value) => onUpdateStyle("fontSize", value)}
        />
        <StudioFontWeightField
          options={getStudioFontWeightOptions(
            document,
            resolveStudioFontFamily(document, fontFamily),
          )}
          value={style.fontWeight ?? 700}
          onChange={(value) => onUpdateStyle("fontWeight", value)}
        />
      </div>
      <StudioTextAlignmentField
        value={getStudioTextAlignment(style)}
        onChange={onUpdateTextAlignment}
      />
      {flexibleText ? (
        <StudioTextVerticalAlignmentField
          value={getStudioTextVerticalAlignment(style)}
          onChange={(value) => onUpdateStyle("alignItems", value)}
        />
      ) : null}
      {flexibleText ? (
        <StudioLineBreakField
          value={getStudioTextWrapMode(style)}
          onChange={(mode) =>
            onUpdateStyle(STUDIO_TEXT_WRAP_MODE_STYLE_KEY, mode)
          }
        />
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <StudioNumberField
          label="Line Height"
          value={Number(style.lineHeight ?? defaultLineHeight)}
          onChange={(value) => onUpdateStyle("lineHeight", value)}
        />
        <StudioNumberField
          label="Letter Spacing"
          value={getStudioLetterSpacingPx(style)}
          onChange={(value) => onUpdateStyle("letterSpacing", value)}
        />
      </div>
      <label className="grid gap-1.5 text-[11px] font-semibold text-[var(--fg2)]">
        <span>Color</span>
        <StudioHexColorPicker
          ariaLabel={colorLabel}
          value={String(style.color ?? "#111827")}
          onChange={(value) => onUpdateStyle("color", value)}
        />
      </label>
    </div>
  );
}

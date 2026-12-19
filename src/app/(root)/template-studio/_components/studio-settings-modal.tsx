"use client";

import { CalendarDays, Image as ImageIcon, Monitor, Users } from "lucide-react";
// jsx: "preserve" 환경의 체크 스크립트가 클래식 변환을 타므로 React 심볼이 필요하다.
import React from "react";

import {
  StudioSettingsDialog,
  type StudioSettingsSection,
} from "@/components/studio/settings/studio-settings-dialog";
import {
  StudioGuideLayerSettings,
  StudioSettingsNumberField,
} from "@/components/studio/settings/studio-settings-fields";
import type {
  StudioTemplateDocument,
  StudioTimetableCapabilityKey,
  StudioWebFontSource,
} from "@/types/template-studio";
import type { StudioFigmaFrameCandidate } from "@/types/template-studio-figma";
import { STUDIO_TEAM_TIMETABLE_BACKGROUND_NODE_ID } from "@/utils/template-studio/team-timetable";
import {
  getStudioAvailableTimetableStatuses,
  getStudioTimetableCapabilities,
} from "@/utils/template-studio/timetable-capabilities";
import {
  getStudioCardStatusGuide,
  getStudioTimetableGuide,
  type StudioGuideTarget,
} from "@/utils/template-studio/timetable-guide";
import {
  getStudioDefaultFontFamily,
  getStudioWebFontSources,
} from "@/utils/template-studio/web-fonts";

import { StudioHexColorPicker } from "@/components/studio/inspector/studio-hex-color-picker";
import {
  StudioFigmaComponentImport,
  type ImportCandidate,
  type ReviewPatch,
} from "@/components/studio/settings/studio-figma-component-import";

type WorkspaceMode = "cards" | "timetable";
type StudioTheme = "dark" | "light";

interface StudioSettingsModalProps {
  activeWorkspaceMode: WorkspaceMode;
  databaseTargetLabel: string;
  document: StudioTemplateDocument;
  /** 열릴 때 보여 줄 분류. 툴바의 가이드 버튼은 Guides를 연다. */
  initialSectionId?: string;
  inputCount: number;
  isReloadDisabled: boolean;
  objectCount: number;
  open: boolean;
  theme: StudioTheme;
  teamConnection?: React.ReactNode;
  onCardsCanvasChange: (nextSize: {
    width?: number;
    height?: number;
    background?: string;
  }) => void;
  onClose: () => void;
  onExportJson: () => void;
  onReloadTemplate: () => void;
  onThemeChange: (theme: StudioTheme) => void;
  onTimetableCapabilityChange: (
    capabilityKey: StudioTimetableCapabilityKey,
    enabled: boolean,
  ) => void;
  onTimetableEntryTitleOrderChange: (mainFirst: boolean) => void;
  onTimetableCanvasChange: (nextSize: {
    width?: number;
    height?: number;
    backgroundColor?: string;
  }) => void;
  onGuideRemove: (target: StudioGuideTarget) => void;
  onGuideUpload: (target: StudioGuideTarget, file: File) => void;
  onWebFontsChange: (sources: StudioWebFontSource[]) => void;
  onDefaultFontFamilyChange?: (family: string | undefined) => void;
  figmaImport: {
    candidates: ImportCandidate[];
    frameCandidate?: StudioFigmaFrameCandidate | null;
    errorMessage: string | null;
    figmaUrl: string;
    isAnalyzing: boolean;
    isImporting: boolean;
    isRemoteSyncing: boolean;
    selectedCandidateId: string | null;
    statusMessage: string | null;
    onAnalyze: () => void;
    onBindingChange: (sourceNodeId: string) => void;
    onCancel: () => void;
    onCandidateSelect: (candidateId: string) => void;
    onReviewChange: (sourceNodeId: string, patch: ReviewPatch) => void;
    onUrlChange: (value: string) => void;
    onConfirm: () => void;
  };
}

const TIMETABLE_CAPABILITY_OPTIONS = [
  {
    capabilityKey: "multi" as const,
    label: "Multi Status",
    description: "Enable the fixed two-entry runtime and Multi card layout.",
  },
  {
    capabilityKey: "offlineMemo" as const,
    label: "Offline Memo Status",
    description: "Enable the Offline Memo entry status and card layout.",
  },
] satisfies Array<{
  capabilityKey: StudioTimetableCapabilityKey;
  label: string;
  description: string;
}>;

/**
 * Template Studio 설정.
 *
 * 공통 설정 다이얼로그에 시간표 전용 섹션(캔버스, 상태 capability)만 넘긴다.
 * 웹 폰트, 데이터, 테마와 문서 정보는 공통 설정이 담당한다.
 */
export function StudioSettingsModal({
  activeWorkspaceMode,
  databaseTargetLabel,
  document,
  initialSectionId,
  inputCount,
  isReloadDisabled,
  objectCount,
  open,
  theme,
  teamConnection,
  onCardsCanvasChange,
  onClose,
  onExportJson,
  onReloadTemplate,
  onThemeChange,
  onTimetableCapabilityChange,
  onTimetableEntryTitleOrderChange,
  onTimetableCanvasChange,
  onGuideRemove,
  onGuideUpload,
  onWebFontsChange,
  onDefaultFontFamilyChange,
  figmaImport,
}: StudioSettingsModalProps) {
  const timetableCanvas = document.domains?.timetable?.canvas;
  const timetableCapabilities = getStudioTimetableCapabilities(
    document.domains?.timetable,
  );
  const timetableGuide = getStudioTimetableGuide(document);
  const timetableGuideAsset = timetableGuide.assetId
    ? document.assets[timetableGuide.assetId]
    : null;
  // Online, Offline과 켜 둔 Multi, Offline Memo 상태마다 카드 가이드를 하나씩 둔다.
  const cardGuideStatuses = getStudioAvailableTimetableStatuses(document).map(
    (status) => {
      const guide = getStudioCardStatusGuide(document, status.id);
      return {
        status,
        assetLabel: guide.assetId
          ? (document.assets[guide.assetId]?.label ?? null)
          : null,
      };
    },
  );

  const setActiveCanvasPreset = (width: number, height: number) => {
    if (activeWorkspaceMode === "timetable") {
      onTimetableCanvasChange({ width, height });
    } else {
      onCardsCanvasChange({ width, height });
    }
  };

  const domainSections: StudioSettingsSection[] = [
    {
      id: "canvas",
      label: "Canvas",
      description: "Size & background",
      navIcon: Monitor,
      content: (
        <>
          <div className="flex items-center gap-2">
            <Monitor size={14} className="text-[var(--accent)]" />
            <h3 className="text-xs font-bold text-[var(--fg)]">Canvas</h3>
            <span className="ml-auto rounded bg-[var(--sel)] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[var(--accent)]">
              {activeWorkspaceMode}
            </span>
          </div>

          <div className="grid gap-2 rounded-xl border border-[var(--field-border)] bg-[var(--field)]/40 p-3">
            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--fg3)]">
              Cards
            </div>
            <div className="grid grid-cols-2 gap-2">
              <StudioSettingsNumberField
                label="Width"
                value={document.canvas.width}
                onChange={(width) => onCardsCanvasChange({ width })}
              />
              <StudioSettingsNumberField
                label="Height"
                value={document.canvas.height}
                onChange={(height) => onCardsCanvasChange({ height })}
              />
            </div>
            <label className="grid gap-1.5 text-[11px] font-semibold text-[var(--fg2)]">
              <span>Background</span>
              <StudioHexColorPicker
                allowTransparent
                ariaLabel="Cards canvas background"
                className="h-9"
                value={document.canvas.background}
                onChange={(background) => onCardsCanvasChange({ background })}
              />
            </label>
          </div>

          <div className="grid gap-2 rounded-xl border border-[var(--field-border)] bg-[var(--field)]/40 p-3">
            <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--fg3)]">
              Timetable
            </div>
            {timetableCanvas ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <StudioSettingsNumberField
                    label="Width"
                    value={timetableCanvas.width}
                    onChange={(width) => onTimetableCanvasChange({ width })}
                  />
                  <StudioSettingsNumberField
                    label="Height"
                    value={timetableCanvas.height}
                    onChange={(height) => onTimetableCanvasChange({ height })}
                  />
                </div>
                {document.graph.nodes[
                  STUDIO_TEAM_TIMETABLE_BACKGROUND_NODE_ID
                ] ? (
                  <p className="text-xs text-[var(--fg3)]">
                    배경은 Timetable의 timetable-background 레이어에서
                    편집합니다.
                  </p>
                ) : (
                  <label className="grid gap-1.5 text-[11px] font-semibold text-[var(--fg2)]">
                    <span>Background</span>
                    <StudioHexColorPicker
                      allowTransparent
                      ariaLabel="Timetable canvas background"
                      className="h-9"
                      value={timetableCanvas.backgroundColor ?? "#EEF2F7"}
                      onChange={(backgroundColor) =>
                        onTimetableCanvasChange({ backgroundColor })
                      }
                    />
                  </label>
                )}
              </>
            ) : (
              <p className="text-xs font-semibold text-[var(--fg3)]">
                This document has no Timetable domain.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              [1920, 1080],
              [4000, 2250],
            ].map(([width, height]) => (
              <button
                className="h-8 rounded-lg border border-[var(--field-border)] bg-[var(--field)] text-[11px] font-semibold text-[var(--fg2)] transition hover:border-[var(--accent)] hover:text-[var(--fg)]"
                key={`${width}x${height}`}
                type="button"
                onClick={() => setActiveCanvasPreset(width, height)}
              >
                {width} × {height}
              </button>
            ))}
          </div>
        </>
      ),
    },
    {
      id: "guides",
      label: "Guides",
      description: "Editor-only overlays",
      navIcon: ImageIcon,
      content: (
        <>
          <div className="flex items-center gap-2">
            <ImageIcon size={14} className="text-[var(--accent)]" />
            <h3 className="text-xs font-bold text-[var(--fg)]">Guide Images</h3>
          </div>

          {timetableCanvas ? (
            <div className="grid gap-2 rounded-xl border border-[var(--field-border)] bg-[var(--field)]/40 p-3">
              <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--fg3)]">
                Timetable
              </div>
              <StudioGuideLayerSettings
                assetLabel={timetableGuideAsset?.label ?? null}
                title="Full timetable"
                description="Editor-only overlay for the whole timetable canvas."
                removeAriaLabel="Remove timetable guide"
                onRemove={() => onGuideRemove({ kind: "timetable" })}
                onUpload={(file) => onGuideUpload({ kind: "timetable" }, file)}
              />
            </div>
          ) : null}

          {cardGuideStatuses.length > 0 ? (
            <div className="grid gap-2 rounded-xl border border-[var(--field-border)] bg-[var(--field)]/40 p-3">
              <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--fg3)]">
                Cards
              </div>
              {cardGuideStatuses.map(({ status, assetLabel }) => {
                const target: StudioGuideTarget = {
                  kind: "cardStatus",
                  statusId: status.id,
                };
                return (
                  <StudioGuideLayerSettings
                    assetLabel={assetLabel}
                    description={`Editor-only overlay while editing the ${status.label} card.`}
                    key={status.id}
                    removeAriaLabel={`Remove ${status.label} card guide`}
                    title={`${status.label} card`}
                    onRemove={() => onGuideRemove(target)}
                    onUpload={(file) => onGuideUpload(target, file)}
                  />
                );
              })}
            </div>
          ) : (
            <p className="text-xs font-semibold text-[var(--fg3)]">
              This document has no Timetable domain.
            </p>
          )}
        </>
      ),
    },
    {
      id: "timetable",
      label: "Timetable",
      description: "Status capabilities",
      navIcon: CalendarDays,
      content: (
        <>
          <div className="flex items-center gap-2">
            <CalendarDays size={14} className="text-[var(--accent)]" />
            <h3 className="text-xs font-bold text-[var(--fg)]">
              Timetable Statuses
            </h3>
          </div>

          {document.domains?.timetable ? (
            <div className="grid gap-2">
              {TIMETABLE_CAPABILITY_OPTIONS.map(
                ({ capabilityKey, label, description }) => {
                  const enabled = timetableCapabilities[capabilityKey].enabled;

                  return (
                    <label
                      className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[var(--field-border)] bg-[var(--field)]/40 p-3"
                      key={capabilityKey}
                    >
                      <span className="grid gap-1">
                        <span className="text-xs font-bold text-[var(--fg)]">
                          {label}
                        </span>
                        <span className="text-[10px] font-semibold leading-relaxed text-[var(--fg3)]">
                          {description}
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-[var(--accent)]">
                          {enabled ? "Enabled" : "Disabled"}
                        </span>
                      </span>
                      <input
                        aria-label={label}
                        checked={enabled}
                        className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                        type="checkbox"
                        onChange={(event) =>
                          onTimetableCapabilityChange(
                            capabilityKey,
                            event.currentTarget.checked,
                          )
                        }
                      />
                    </label>
                  );
                },
              )}
              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[var(--field-border)] bg-[var(--field)]/40 p-3">
                <span className="grid gap-1">
                  <span className="text-xs font-bold text-[var(--fg)]">
                    Main title first
                  </span>
                  <span className="text-[10px] font-semibold leading-relaxed text-[var(--fg3)]">
                    Show the main title input above the sub title input in
                    the runtime form.
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-[var(--accent)]">
                    {document.domains.timetable.entryTitleOrder === "mainFirst"
                      ? "Enabled"
                      : "Disabled"}
                  </span>
                </span>
                <input
                  aria-label="Main title first"
                  checked={
                    document.domains.timetable.entryTitleOrder === "mainFirst"
                  }
                  className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                  type="checkbox"
                  onChange={(event) =>
                    onTimetableEntryTitleOrderChange(
                      event.currentTarget.checked,
                    )
                  }
                />
              </label>
            </div>
          ) : (
            <p className="text-xs font-semibold text-[var(--fg3)]">
              This document has no Timetable domain.
            </p>
          )}
          {document.domains?.timetable ? (
            <StudioFigmaComponentImport {...figmaImport} />
          ) : null}
        </>
      ),
    },
  ];

  if (document.domains?.timetable?.team && teamConnection) {
    domainSections.push({
      id: "team-connection",
      label: "팀 연결",
      description: "팀 선택 · 멤버 배치",
      navIcon: Users,
      content: teamConnection,
    });
  }

  return (
    <StudioSettingsDialog
      compactMobile={Boolean(document.domains?.timetable?.team)}
      common={{
        theme,
        onThemeChange,
        webFonts: {
          sources: getStudioWebFontSources(document),
          defaultFontFamily: getStudioDefaultFontFamily(document),
          onDefaultFontFamilyChange,
          onChange: onWebFontsChange,
        },
        data: {
          isReloadDisabled,
          onReloadTemplate,
          onExportJson,
        },
        documentInfo: {
          databaseTargetLabel,
          schemaLabel: `${document.schema} v${document.version}`,
          objectCount,
          inputCount,
        },
      }}
      description="Template document settings"
      domainSections={domainSections}
      initialSectionId={initialSectionId}
      open={open}
      title="Settings"
      onClose={onClose}
    />
  );
}

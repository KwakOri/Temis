"use client";

import EngineFilterChips from "@/components/admin/EngineFilterChips";
import LegacyChip from "@/components/admin/LegacyChip";
import {
  useAdminCustomOrderTemplateAccess,
  useGrantCustomOrderTemplateAccess,
  useRevokeCustomOrderTemplateAccess,
} from "@/hooks/query/useAdminOrders";
import type {
  TimetableOrderTemplateAccess,
  TimetableOrderTemplateCandidate,
} from "@/types/customTimetableOrderAccess";
import {
  CheckCircle,
  LockKeyhole,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import { useState } from "react";

type EngineFilter = "all" | "studio" | "legacy";

const ENGINE_FILTERS = [
  { value: "all", label: "전체" },
  { value: "studio", label: "에디터" },
  { value: "legacy", label: "레거시" },
] as const satisfies readonly { value: EngineFilter; label: string }[];

const formatDate = (value?: string | null) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
};

const Cover = ({
  url,
  className,
}: {
  url: string | null | undefined;
  className: string;
}) => (
  <div
    className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-gray-100 ${className}`}
  >
    {url ? (
      // eslint-disable-next-line @next/next/no-img-element -- Admin access cards use the stored catalog cover URL.
      <img src={url} alt="" className="h-full w-full object-cover" />
    ) : (
      <ShieldCheck className="h-5 w-5 text-green-600" />
    )}
  </div>
);

/** 시간표 맞춤 주문 상세에서 고객에게 시간표 템플릿 권한을 바로 주고 회수한다. */
export default function TimetableOrderTemplateAccessPanel({
  orderId,
}: {
  orderId: string;
}) {
  const { data, isLoading, error } = useAdminCustomOrderTemplateAccess(orderId);
  const grantMutation = useGrantCustomOrderTemplateAccess();
  const revokeMutation = useRevokeCustomOrderTemplateAccess();

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [query, setQuery] = useState("");
  const [engine, setEngine] = useState<EngineFilter>("all");

  const busy = grantMutation.isPending || revokeMutation.isPending;
  const accesses = data?.accesses ?? [];
  const hasAccess = accesses.length > 0;
  const showPicker = !hasAccess || isPickerOpen;

  const ownedIds = new Set(accesses.map((access) => access.template_id));
  const normalizedQuery = query.trim().toLowerCase();
  const candidates = (data?.candidates ?? []).filter(
    (template) =>
      !ownedIds.has(template.id) &&
      (engine === "all" || template.engine === engine) &&
      (!normalizedQuery ||
        template.name.toLowerCase().includes(normalizedQuery)),
  );

  const handleGrant = async () => {
    if (!selectedTemplateId) return;
    try {
      const result = await grantMutation.mutateAsync({
        orderId,
        templateId: selectedTemplateId,
      });
      setSelectedTemplateId("");
      setIsPickerOpen(false);
      if (result.alreadyGranted) {
        window.alert("이미 권한이 있는 템플릿입니다.");
      }
    } catch (grantError) {
      window.alert(
        grantError instanceof Error
          ? grantError.message
          : "시간표 템플릿 권한 부여에 실패했습니다.",
      );
    }
  };

  const handleRevoke = async (access: TimetableOrderTemplateAccess) => {
    const templateName = access.template?.name || access.template_id;
    if (
      !window.confirm(
        `${templateName} 템플릿 권한을 회수할까요? 고객이 더 이상 이 템플릿을 쓸 수 없게 됩니다.`,
      )
    ) {
      return;
    }
    try {
      await revokeMutation.mutateAsync({
        orderId,
        templateId: access.template_id,
        userId: access.user_id,
      });
    } catch (revokeError) {
      window.alert(
        revokeError instanceof Error
          ? revokeError.message
          : "시간표 템플릿 권한 회수에 실패했습니다.",
      );
    }
  };

  const renderCandidate = (template: TimetableOrderTemplateCandidate) => {
    const isSelected = selectedTemplateId === template.id;
    return (
      <button
        key={template.id}
        type="button"
        role="radio"
        aria-checked={isSelected}
        aria-label={`${template.name} 템플릿 선택`}
        onClick={() => setSelectedTemplateId(template.id)}
        disabled={busy}
        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
          isSelected
            ? "border-secondary bg-secondary/5 ring-1 ring-secondary"
            : "border-gray-200 bg-white hover:border-secondary/50 hover:bg-gray-50"
        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2`}
      >
        <Cover url={template.thumbnail_url} className="h-16 w-24 rounded-lg" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-gray-900">
              {template.name}
            </span>
            {template.engine === "legacy" ? <LegacyChip /> : null}
          </span>
          <span className="mt-1 block line-clamp-2 text-xs text-gray-500">
            {template.description || "설명 없음"}
          </span>
          <span className="mt-1 block text-[11px] text-gray-400">
            게시됨 · 수정 {formatDate(template.updated_at)} · 기존 권한{" "}
            {template.existing_access_count}명
          </span>
        </span>
        <span
          className={`mt-1 h-4 w-4 shrink-0 rounded-full border ${
            isSelected ? "border-[5px] border-secondary" : "border-gray-300"
          }`}
          aria-hidden="true"
        />
      </button>
    );
  };

  return (
    <div
      className="rounded-xl border border-secondary/30 bg-secondary/5 p-4"
      data-testid="timetable-order-template-access"
    >
      <div className="flex items-start gap-2">
        <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
        <div className="text-sm">
          <p className="font-semibold text-gray-900">템플릿 권한</p>
          <p className="mt-1 leading-relaxed text-gray-600">
            이 주문 고객이 가진 시간표 템플릿 권한입니다. 주문 상태와 별도로
            바로 부여·회수되며, 저장 버튼을 누르지 않아도 반영됩니다.
          </p>
        </div>
      </div>

      {isLoading ? (
        <p className="mt-3 rounded-lg border border-dashed border-gray-300 px-3 py-4 text-center text-xs text-gray-500">
          권한 정보를 불러오는 중...
        </p>
      ) : error ? (
        <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error instanceof Error
            ? error.message
            : "시간표 템플릿 권한을 불러오지 못했습니다."}
        </p>
      ) : (
        <>
          {hasAccess ? (
            <div className="mt-3 space-y-2" role="list">
              {accesses.map((access) => (
                <div
                  key={access.id}
                  role="listitem"
                  className="rounded-lg border border-green-200 bg-white p-3"
                >
                  <div className="flex items-start gap-3">
                    <Cover
                      url={access.template?.thumbnail_url}
                      className="h-12 w-16"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-gray-900">
                          {access.template?.name || access.template_id}
                        </p>
                        {access.template?.engine === "legacy" ? (
                          <LegacyChip />
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-green-700">
                        {access.access_level === "write" ? "편집" : "보기"}{" "}
                        권한 · {formatDate(access.granted_at)}
                        {access.is_purchase ? " · 구매" : ""}
                      </p>
                      <p className="mt-1 text-[11px] text-gray-500">
                        관리자 #{access.granted_by}
                      </p>
                    </div>
                    {access.is_purchase ? (
                      <span className="shrink-0 text-[11px] text-gray-400">
                        구매 권한
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleRevoke(access)}
                        disabled={busy}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        회수
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
              이 고객에게 부여된 시간표 템플릿 권한이 아직 없습니다.
            </p>
          )}

          {hasAccess && !isPickerOpen ? (
            <button
              type="button"
              onClick={() => {
                setSelectedTemplateId("");
                setIsPickerOpen(true);
              }}
              disabled={busy}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-secondary/50 bg-white px-4 py-2.5 text-sm font-semibold text-secondary transition-colors hover:bg-secondary/5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              템플릿 추가 부여
            </button>
          ) : null}

          {showPicker ? (
            <div className="mt-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-gray-700">
                  {hasAccess ? "추가로 부여할 템플릿" : "부여할 템플릿"}
                </p>
                {hasAccess ? (
                  <button
                    type="button"
                    onClick={() => setIsPickerOpen(false)}
                    className="text-xs text-gray-500 underline hover:text-gray-700"
                  >
                    닫기
                  </button>
                ) : null}
              </div>
              <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <EngineFilterChips
                  items={ENGINE_FILTERS}
                  value={engine}
                  onChange={setEngine}
                />
                <label className="relative block sm:w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="템플릿 이름 검색"
                    aria-label="템플릿 이름 검색"
                    className="w-full rounded-md border border-gray-300 bg-white py-1.5 pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-secondary"
                  />
                </label>
              </div>
              {candidates.length > 0 ? (
                <div
                  className="max-h-72 space-y-2 overflow-y-auto"
                  role="radiogroup"
                  aria-label="권한을 부여할 시간표 템플릿"
                >
                  {candidates.map(renderCandidate)}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-gray-300 px-3 py-4 text-center text-xs text-gray-500">
                  선택 가능한 비공개 시간표 템플릿이 없습니다.
                </p>
              )}
              <button
                type="button"
                onClick={() => void handleGrant()}
                disabled={!selectedTemplateId || busy}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md bg-secondary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-secondary/90 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <CheckCircle className="h-4 w-4" />
                {grantMutation.isPending
                  ? "권한 부여 중..."
                  : "선택 템플릿 권한 부여"}
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

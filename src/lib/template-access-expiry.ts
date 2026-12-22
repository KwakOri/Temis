/**
 * 기간제 이용 권한 공통 규칙.
 *
 * template_access.expires_at이 NULL이면 영구 권한이고, 값이 있으면 그 시각
 * 전까지만 유효하다. 권한을 확인하는 모든 쿼리는 이 파일의 규칙을 같이 쓴다.
 */

export const MAX_ACCESS_DAYS = 3650;

/** supabase-js `.or()`에 넘기는 「아직 유효한 권한」 조건. */
export function activeTemplateAccessFilter(now: Date = new Date()): string {
  return `expires_at.is.null,expires_at.gt.${now.toISOString()}`;
}

export function isTemplateAccessActive(
  expiresAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!expiresAt) return true;
  const time = Date.parse(expiresAt);
  if (Number.isNaN(time)) return false;
  return time > now.getTime();
}

/** 플랜 이용 기간(일) 입력값 검증. null/빈 값은 영구. */
export function parseAccessDays(
  value: unknown,
): { ok: true; value: number | null } | { ok: false } {
  if (value === null || value === undefined || value === "") {
    return { ok: true, value: null };
  }
  const days = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(days) || days < 1 || days > MAX_ACCESS_DAYS) {
    return { ok: false };
  }
  return { ok: true, value: days };
}

/** 관리자 입력 만료 시각 검증. null/빈 값은 영구. */
export function parseExpiresAt(
  value: unknown,
): { ok: true; value: string | null } | { ok: false } {
  if (value === null || value === undefined || value === "") {
    return { ok: true, value: null };
  }
  if (typeof value !== "string") return { ok: false };
  const time = Date.parse(value);
  if (Number.isNaN(time)) return { ok: false };
  return { ok: true, value: new Date(time).toISOString() };
}

/** 관리자 화면 기간 버튼: 지금부터 N일. */
export function expiresAtAfterDays(days: number, now: Date = new Date()): string {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

/** 「2026-12-31」(KST 날짜)까지 쓰게 하려면 그다음 날 0시(KST)에 끝난다. */
export function expiresAtEndOfKstDate(date: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const start = Date.parse(`${date}T00:00:00+09:00`);
  if (Number.isNaN(start)) return null;
  return new Date(start + 24 * 60 * 60 * 1000).toISOString();
}

/**
 * 화면 표시용 「2026.12.31」 (KST). 쓸 수 있는 마지막 날을 보여 주려고
 * 만료 시각 바로 앞(1ms 전)의 날짜를 쓴다. 자정에 끝나는 권한이 다음 날로
 * 보이지 않게 하기 위해서다.
 */
export function formatAccessExpiry(expiresAt: string): string {
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(Date.parse(expiresAt) - 1));
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}.${get("month")}.${get("day")}`;
}

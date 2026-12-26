/**
 * 플랜 기간 세일 가격 계산.
 * sale_starts_at <= now < sale_ends_at 이고 sale_price가 정가보다 낮을 때만 세일가를 쓴다.
 * 상점 표시와 구매 신청(quoted_price) 모두 이 함수를 거쳐 같은 금액을 쓴다.
 */
export interface PlanPricingFields {
  price: number | null;
  sale_price?: number | null;
  sale_starts_at?: string | null;
  sale_ends_at?: string | null;
  sale_label?: string | null;
}

export interface EffectivePlanPrice {
  /** 지금 내야 하는 금액 */
  price: number;
  /** 정가 */
  regularPrice: number;
  onSale: boolean;
  saleLabel: string | null;
  saleEndsAt: string | null;
}

export function getEffectivePlanPrice(
  plan: PlanPricingFields,
  now: Date = new Date(),
): EffectivePlanPrice {
  const regularPrice = plan.price ?? 0;
  const regular: EffectivePlanPrice = {
    price: regularPrice,
    regularPrice,
    onSale: false,
    saleLabel: null,
    saleEndsAt: null,
  };

  if (
    plan.sale_price === null ||
    plan.sale_price === undefined ||
    !plan.sale_starts_at ||
    !plan.sale_ends_at
  ) {
    return regular;
  }

  const startsAt = Date.parse(plan.sale_starts_at);
  const endsAt = Date.parse(plan.sale_ends_at);
  const nowMs = now.getTime();

  if (
    !Number.isFinite(startsAt) ||
    !Number.isFinite(endsAt) ||
    nowMs < startsAt ||
    nowMs >= endsAt ||
    plan.sale_price >= regularPrice
  ) {
    return regular;
  }

  return {
    price: plan.sale_price,
    regularPrice,
    onSale: true,
    saleLabel: plan.sale_label?.trim() || null,
    saleEndsAt: plan.sale_ends_at,
  };
}

/** 세일 종료 시각을 한국 시간 「1/1 23:59까지」 형태로 */
export function formatSaleEndsAt(saleEndsAt: string): string {
  // 종료 시각은 그 순간 직전까지 유효하므로 1분 빼서 보여 준다(1/2 00:00 → 1/1 23:59).
  const end = new Date(Date.parse(saleEndsAt) - 60_000);
  const parts = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(end);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("month")}/${get("day")} ${get("hour")}:${get("minute")}까지`;
}

export interface PlanSaleColumns {
  sale_price: number | null;
  sale_starts_at: string | null;
  sale_ends_at: string | null;
  sale_label: string | null;
}

export type ParsePlanSaleResult =
  | { ok: true; value: PlanSaleColumns | undefined }
  | { ok: false; error: string };

/**
 * 관리자 플랜 API 입력의 세일 값 검사.
 * sale_price가 undefined면 세일 칸을 건드리지 않고(value undefined),
 * null이면 세일을 지우고, 숫자면 기간까지 검사해 저장 값을 돌려준다.
 */
export function parsePlanSaleInput(
  body: Record<string, unknown>,
): ParsePlanSaleResult {
  const salePrice = body.sale_price;
  if (salePrice === undefined) return { ok: true, value: undefined };
  if (salePrice === null) {
    return {
      ok: true,
      value: {
        sale_price: null,
        sale_starts_at: null,
        sale_ends_at: null,
        sale_label: null,
      },
    };
  }
  if (
    typeof salePrice !== "number" ||
    !Number.isInteger(salePrice) ||
    salePrice < 0
  ) {
    return { ok: false, error: "세일가는 0 이상의 정수여야 합니다." };
  }
  const startsAt =
    typeof body.sale_starts_at === "string"
      ? Date.parse(body.sale_starts_at)
      : NaN;
  const endsAt =
    typeof body.sale_ends_at === "string" ? Date.parse(body.sale_ends_at) : NaN;
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt)) {
    return { ok: false, error: "세일 시작·종료 시각이 필요합니다." };
  }
  if (endsAt <= startsAt) {
    return {
      ok: false,
      error: "세일 종료 시각은 시작 시각보다 뒤여야 합니다.",
    };
  }
  const label =
    typeof body.sale_label === "string" ? body.sale_label.trim() : "";
  return {
    ok: true,
    value: {
      sale_price: salePrice,
      sale_starts_at: new Date(startsAt).toISOString(),
      sale_ends_at: new Date(endsAt).toISOString(),
      sale_label: label ? label.slice(0, 40) : null,
    },
  };
}

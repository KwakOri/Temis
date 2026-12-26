import {
  formatSaleEndsAt,
  getEffectivePlanPrice,
  type PlanPricingFields,
} from "@/lib/plan-pricing";

interface PlanPriceProps {
  plan: PlanPricingFields;
  /** 금액 글자 클래스(크기·색) */
  priceClassName?: string;
  /** 세일 문구 줄을 보일지 */
  showSaleNote?: boolean;
}

/** 플랜 가격. 세일 중이면 정가에 줄을 긋고 세일가와 「신작 특가 · 1/1 23:59까지」를 보여 준다. */
export default function PlanPrice({
  plan,
  priceClassName = "",
  showSaleNote = true,
}: PlanPriceProps) {
  const pricing = getEffectivePlanPrice(plan);

  if (!pricing.onSale) {
    return (
      <div className={priceClassName}>₩{pricing.price.toLocaleString()}</div>
    );
  }

  const note = [
    pricing.saleLabel,
    pricing.saleEndsAt ? formatSaleEndsAt(pricing.saleEndsAt) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-xs font-normal text-dark-gray/50 line-through">
          ₩{pricing.regularPrice.toLocaleString()}
        </span>
        <span className={priceClassName}>
          ₩{pricing.price.toLocaleString()}
        </span>
      </div>
      {showSaleNote && note && (
        <div className="mt-1 inline-block rounded bg-secondary px-1.5 py-0.5 text-xs font-medium text-white">
          {note}
        </div>
      )}
    </div>
  );
}

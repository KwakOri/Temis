import {
  FAST_DELIVERY_OPTION,
  OTHER_OPTIONS,
  REQUIRED_AREA_OPTIONS,
  normalizeOtherOptionValue,
} from "@/constants/constants";
import { supabase } from "@/lib/supabase";

/**
 * 시간표 맞춤 주문 견적을 서버에서 계산한다(클라이언트가 보낸 priceQuoted는
 * 믿지 않는다). 계산 방식은 CustomOrderForm의 화면 계산과 같고, 참·거짓
 * 판정도 라우트가 selected_options를 만드는 방식(truthy)과 맞춘다.
 *
 * - 외부 계약이면 0원
 * - 필수 영역 가격 + 선택 옵션(활성 timetable 가격 옵션, 없으면 기타 옵션)
 *   가격을 더하거나(할인 옵션은) 뺀다. 모르는 옵션은 0원
 * - 빠른 마감이면 배수 적용
 */
export async function computeTimetableOrderPrice(input: {
  requiredArea?: unknown;
  selectedOptions?: unknown;
  fastDelivery?: unknown;
  externalContract?: unknown;
}): Promise<number> {
  const requiredArea =
    typeof input.requiredArea === "string" ? input.requiredArea : "";

  if (Boolean(input.externalContract) || requiredArea === "external_contract") {
    return 0;
  }

  let total =
    REQUIRED_AREA_OPTIONS.find((option) => option.value === requiredArea)
      ?.price ?? 0;

  const selectedValues =
    input.selectedOptions && typeof input.selectedOptions === "object"
      ? Object.entries(input.selectedOptions as Record<string, unknown>)
          .filter(([, isSelected]) => Boolean(isSelected))
          .map(([value]) => value)
      : [];

  if (selectedValues.length > 0) {
    const { data: dbOptions, error } = await supabase
      .from("price_options")
      .select("value, price, is_discount")
      .eq("category", "timetable")
      .eq("is_enabled", true);

    if (error) {
      throw error;
    }

    for (const value of selectedValues) {
      const dbOption = dbOptions?.find((option) => option.value === value);
      if (dbOption) {
        total += dbOption.is_discount ? -dbOption.price : dbOption.price;
        continue;
      }

      const normalized = normalizeOtherOptionValue(value);
      const otherOption = OTHER_OPTIONS.find(
        (option) => option.value === normalized
      );
      if (otherOption) {
        total += otherOption.is_discount
          ? -otherOption.price
          : otherOption.price;
      }
    }
  }

  if (input.fastDelivery) {
    total *= FAST_DELIVERY_OPTION.multiplier;
  }

  return Math.max(0, Math.round(total));
}

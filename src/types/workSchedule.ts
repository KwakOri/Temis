// 공개 작업 예정표 항목 (주문 ID·선택 옵션·이메일은 내보내지 않음)
export interface WorkScheduleOrder {
  id: string; // 화면 key용 순번 (실제 주문 ID 아님)
  email_prefix: string; // 마스킹된 닉네임
  deadline: string | null;
  status: "accepted" | "in_progress";
  is_fast_delivery?: boolean; // 내부 주문의 경우에만 존재
  source: "internal" | "legacy" | "thumbnail";
}

export interface WorkScheduleResponse {
  orders: WorkScheduleOrder[];
}

export type DeadlineStatus = "none" | "overdue" | "urgent" | "normal";

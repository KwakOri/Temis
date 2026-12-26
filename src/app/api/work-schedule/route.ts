import { supabase } from "@/lib/supabase";
import { supabaseAdminServer } from "@/lib/supabase-admin-server";
import type { WorkScheduleOrder } from "@/types/workSchedule";
import { NextResponse } from "next/server";

// 닉네임 마스킹 함수
function maskName(name: string | null | undefined): string {
  if (!name) return "Unknown";

  if (name.length === 1) {
    return `${name[0]}*${name[0]}`;
  } else {
    return `${name[0]}*${name[name.length - 1]}`;
  }
}

// 빠른 마감 옵션 포함 여부 (기존 화면 판정과 동일: 배열은 값 일치, 문자열은 포함 여부)
function isFastDeliveryOrder(selectedOptions: unknown): boolean {
  if (Array.isArray(selectedOptions)) {
    return (
      selectedOptions.includes("빠른 마감") ||
      selectedOptions.includes("fast_delivery")
    );
  }
  if (typeof selectedOptions === "string") {
    return (
      selectedOptions.includes("빠른 마감") ||
      selectedOptions.includes("fast_delivery")
    );
  }
  return false;
}

// 작업 예정표 조회 (공개 API — 랜딩 페이지 PROGRESS / /work-schedule에서 사용)
export async function GET() {
  try {
    // 1. 일반 주문들을 조회 (deadline이 null이 아닌 경우만)
    const { data: orders, error: ordersError } = await supabase
      .from("custom_timetable_orders")
      .select(
        `
        deadline,
        status,
        selected_options,
        users!inner(
          name
        )
      `,
      )
      .in("status", ["accepted", "in_progress"])
      .not("deadline", "is", null)
      .order("deadline", { ascending: true });

    if (ordersError) {
      console.error("Orders query error:", ordersError);
      return NextResponse.json(
        {
          error: "작업 예정표 조회 중 오류가 발생했습니다.",
        },
        { status: 500 },
      );
    }

    // 2. 레거시 주문들을 조회
    const { data: legacyOrders, error: legacyError } = await supabase
      .from("legacy_custom_orders")
      .select(
        `
        nickname,
        deadline,
        status
      `,
      )
      .in("status", ["accepted", "in_progress"])
      .order("deadline", { ascending: true, nullsFirst: false });

    if (legacyError) {
      console.error("Legacy orders query error:", legacyError);
      return NextResponse.json(
        {
          error: "레거시 주문 조회 중 오류가 발생했습니다.",
        },
        { status: 500 },
      );
    }

    // 3. 썸네일 주문들을 조회
    // 썸네일 주문 테이블은 브라우저용 키에 공개되지 않으므로 서버 전용 클라이언트를 사용한다.
    const { data: thumbnailOrders, error: thumbnailError } =
      await supabaseAdminServer
        .from("custom_thumbnail_orders")
        .select(
          `
        deadline,
        status,
        users!inner(
          name
        )
      `,
        )
        .in("status", ["accepted", "in_progress"])
        .order("deadline", { ascending: true, nullsFirst: false });

    if (thumbnailError) {
      console.error("Thumbnail orders query error:", thumbnailError);
      return NextResponse.json(
        {
          error: "썸네일 작업 일정 조회 중 오류가 발생했습니다.",
        },
        { status: 500 },
      );
    }

    // 공개 API이므로 주문 ID·선택 옵션·이메일 등은 내보내지 않는다.
    // 이름은 마스킹하고, 이름이 없으면 이메일 대신 "Unknown"으로 표시한다.
    type PublicWorkScheduleOrder = Omit<WorkScheduleOrder, "id">;

    // 4. 일반 주문 가공
    const processedOrders: PublicWorkScheduleOrder[] = (orders || []).map(
      (order) => ({
        email_prefix: maskName(order.users?.name),
        deadline: order.deadline,
        status: order.status as WorkScheduleOrder["status"],
        is_fast_delivery: isFastDeliveryOrder(order.selected_options),
        source: "internal", // 내부 주문 표시
      }),
    );

    // 5. 레거시 주문 가공
    const processedLegacyOrders: PublicWorkScheduleOrder[] = (
      legacyOrders || []
    ).map((order) => ({
      email_prefix: maskName(order.nickname),
      deadline: order.deadline,
      status: order.status as WorkScheduleOrder["status"],
      source: "legacy", // 레거시 주문 표시
    }));

    // 6. 썸네일 주문 가공
    const processedThumbnailOrders: PublicWorkScheduleOrder[] = (
      thumbnailOrders || []
    ).map((order) => ({
      email_prefix: maskName(order.users?.name),
      deadline: order.deadline,
      status: order.status as WorkScheduleOrder["status"],
      source: "thumbnail",
    }));

    // 모든 주문을 마감일 기준으로 정렬한다.
    const allOrders = [
      ...processedLegacyOrders,
      ...processedOrders,
      ...processedThumbnailOrders,
    ].sort((a, b) => {
      if (!a.deadline && !b.deadline) return 0;
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    });

    // 화면 key용 순번 id (실제 주문 ID 아님)
    const publicOrders: WorkScheduleOrder[] = allOrders.map((order, index) => ({
      id: String(index + 1),
      ...order,
    }));

    return NextResponse.json({
      orders: publicOrders,
      total: publicOrders.length,
      breakdown: {
        legacy: processedLegacyOrders.length,
        internal: processedOrders.length,
        thumbnail: processedThumbnailOrders.length,
      },
    });
  } catch (error) {
    console.error("Work schedule fetch error:", error);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 },
    );
  }
}

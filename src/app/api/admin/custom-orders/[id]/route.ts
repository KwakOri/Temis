import { supabase } from "@/lib/supabase";
import { TablesUpdate } from "@/types/supabase";
import { isAdminEmail, verifySessionToken } from "@/lib/auth/session";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";


// 관리자 권한 확인
async function checkAdminPermission(userId: number): Promise<boolean> {
  try {
    const { data: user, error } = await supabase
      .from("users")
      .select("role, email")
      .eq("id", userId)
      .single();

    if (error || !user) return false;

    if (user.role === "admin") return true;

    return isAdminEmail(user.email);
  } catch {
    return false;
  }
}

// 주문 상태 업데이트
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // JWT 토큰 확인
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;

    if (!token) {
      return NextResponse.json(
        { error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    // 세션 검증 (서명·만료 + DB 사용자 존재·token_version)
    const decoded = await verifySessionToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "유효하지 않은 인증 토큰입니다." }, { status: 401 });
    }
    const userId = Number(decoded.userId);

    // 관리자 권한 확인
    const isAdmin = await checkAdminPermission(userId);
    if (!isAdmin) {
      return NextResponse.json(
        { error: "관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const { status, admin_notes, price_quoted, deadline } = await request.json();
    const resolvedParams = await params;
    const orderId = resolvedParams.id;

    // 유효한 상태값 검증
    const validStatuses = [
      "pending",
      "accepted",
      "in_progress",
      "completed",
      "cancelled",
    ];
    if (status && !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: "유효하지 않은 상태값입니다." },
        { status: 400 }
      );
    }

    // 업데이트할 데이터 구성
    const updateData: TablesUpdate<"custom_timetable_orders"> = {
      updated_at: new Date().toISOString(),
    };

    if (status) updateData.status = status;
    if (admin_notes !== undefined) updateData.admin_notes = admin_notes;
    if (price_quoted !== undefined) updateData.price_quoted = price_quoted;
    if (deadline !== undefined) updateData.deadline = deadline;

    // 데이터베이스 업데이트
    const { data: order, error } = await supabase
      .from("custom_timetable_orders")
      .update(updateData)
      .eq("id", orderId)
      .select(
        `
        *,
        users!inner(id, name, email)
      `
      )
      .single();

    if (error) {
      console.error("Database error:", error);
      return NextResponse.json(
        { error: "주문 업데이트 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    if (!order) {
      return NextResponse.json(
        { error: "주문을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: "주문이 성공적으로 업데이트되었습니다.",
      order,
    });
  } catch (error) {
    console.error("Order update error:", error);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

// 주문 상세 조회
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // JWT 토큰 확인
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;

    if (!token) {
      return NextResponse.json(
        { error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    // 세션 검증 (서명·만료 + DB 사용자 존재·token_version)
    const decoded = await verifySessionToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "유효하지 않은 인증 토큰입니다." }, { status: 401 });
    }
    const userId = Number(decoded.userId);

    // 관리자 권한 확인
    const isAdmin = await checkAdminPermission(userId);
    if (!isAdmin) {
      return NextResponse.json(
        { error: "관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const resolvedParams = await params;
    const orderId = resolvedParams.id;

    const { data: order, error } = await supabase
      .from("custom_timetable_orders")
      .select(
        `
        *,
        users!inner(id, name, email)
      `
      )
      .eq("id", orderId)
      .single();

    if (error) {
      console.error("Database error:", error);
      return NextResponse.json(
        { error: "주문 조회 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    if (!order) {
      return NextResponse.json(
        { error: "주문을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ order });
  } catch (error) {
    console.error("Order fetch error:", error);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

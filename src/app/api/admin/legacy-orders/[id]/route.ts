import { supabase } from "@/lib/supabase";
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

// 레거시 주문 수정
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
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

    const body = await request.json();
    const { email, nickname, status, deadline } = body;

    // 입력 검증
    if (!email || !nickname || !status) {
      return NextResponse.json(
        { error: "필수 필드가 누락되었습니다." },
        { status: 400 }
      );
    }

    // 레거시 주문 수정
    const { data: updatedOrder, error } = await supabase
      .from("legacy_custom_orders")
      .update({
        email,
        nickname,
        status,
        deadline: deadline || null,
      })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("Database error:", error);
      return NextResponse.json(
        { error: "레거시 주문 수정 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json({ order: updatedOrder });
  } catch (error) {
    console.error("Legacy order update error:", error);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

// 레거시 주문 삭제
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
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

    // 레거시 주문 삭제
    const { error } = await supabase
      .from("legacy_custom_orders")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("Database error:", error);
      return NextResponse.json(
        { error: "레거시 주문 삭제 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Legacy order delete error:", error);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

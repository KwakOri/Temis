import { requireAdmin } from "@/lib/auth/middleware";
import { teamService } from "@/services/server/teamService";
import { NextRequest, NextResponse } from "next/server";

// Search users
export async function GET(request: NextRequest) {
  try {
    // 관리자만 회원 검색 가능 (DB 현재 role 기준)
    const adminCheck = await requireAdmin(request);
    if (adminCheck instanceof NextResponse) {
      return adminCheck;
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q");

    if (!query || query.trim().length === 0) {
      return NextResponse.json(
        { error: "검색어를 입력해주세요." },
        { status: 400 }
      );
    }

    if (query.trim().length < 2) {
      return NextResponse.json(
        { error: "검색어는 최소 2글자 이상 입력해주세요." },
        { status: 400 }
      );
    }

    const users = await teamService.searchUsers(query.trim());
    return NextResponse.json(users);
  } catch (error) {
    console.error("Error searching users:", error);
    return NextResponse.json(
      { error: "사용자 검색에 실패했습니다." },
      { status: 500 }
    );
  }
}
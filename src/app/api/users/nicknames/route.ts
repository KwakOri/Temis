import { requireAuth } from "@/lib/auth/middleware";
import { supabase } from "@/lib/supabase";
import { teamScheduleService } from "@/services/server/teamScheduleService";
import { NextRequest, NextResponse } from "next/server";

interface UserNickname {
  id: number;
  name: string | null;
}

const MAX_USER_IDS = 50;

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { user: requester } = authResult;

    const { searchParams } = new URL(request.url);
    const userIdsParam = searchParams.get("user_ids");

    if (!userIdsParam) {
      return NextResponse.json(
        { error: "user_ids는 필수 파라미터입니다." },
        { status: 400 }
      );
    }

    const userIds = userIdsParam
      .split(",")
      .map((id) => Number(id.trim()))
      .filter((id) => !Number.isNaN(id));

    if (userIds.length === 0 || userIds.length > MAX_USER_IDS) {
      return NextResponse.json(
        { error: "유효한 user_ids가 필요합니다." },
        { status: 400 }
      );
    }

    // 관리자가 아니면 같은 팀 멤버(본인 포함)의 닉네임만 조회
    let allowedUserIds = userIds;
    if (requester.role !== "admin") {
      const teammateIds = await teamScheduleService.filterTeammateUserIds(
        Number(requester.userId),
        userIds
      );
      allowedUserIds = userIds.filter((id) => teammateIds.has(id));
    }

    const { data, error } =
      allowedUserIds.length > 0
        ? await supabase.from("users").select("id, name").in("id", allowedUserIds)
        : { data: [], error: null };

    if (error) {
      throw error;
    }

    const userMap = new Map<number, UserNickname>(
      (data ?? []).map((user) => [user.id, { id: user.id, name: user.name }])
    );

    const users = userIds.map((id) => {
      const user = userMap.get(id);
      return {
        id,
        name: user?.name ?? null,
      };
    });

    return NextResponse.json({
      success: true,
      users,
      userIds,
    });
  } catch (error) {
    console.error("Error fetching user nicknames:", error);
    return NextResponse.json(
      { error: "닉네임 조회에 실패했습니다." },
      { status: 500 }
    );
  }
}

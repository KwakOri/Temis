import { requireAuth } from "@/lib/auth/middleware";
import { teamScheduleService } from "@/services/server/teamScheduleService";
import { NextRequest, NextResponse } from "next/server";

// 특정 팀의 특정 주차 시간표 조회 (모든 멤버)
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ teamId: string; weekStartDate: string }> }
) {
  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }

    const { teamId, weekStartDate } = await params;

    if (!teamId || !weekStartDate) {
      return NextResponse.json(
        { error: "팀 ID와 주 시작일이 필요합니다." },
        { status: 400 }
      );
    }

    // 팀 멤버(또는 관리자)만 조회 가능
    const { user } = authResult;
    if (
      user.role !== "admin" &&
      !(await teamScheduleService.isTeamMember(teamId, Number(user.userId)))
    ) {
      return NextResponse.json(
        { error: "해당 팀의 시간표를 볼 권한이 없습니다." },
        { status: 403 }
      );
    }

    const schedules = await teamScheduleService.getTeamSchedules(teamId, weekStartDate);

    return NextResponse.json(schedules);
  } catch (error) {
    console.error("Error fetching team schedules:", error);
    return NextResponse.json(
      { error: "팀 시간표를 가져오는데 실패했습니다." },
      { status: 500 }
    );
  }
}
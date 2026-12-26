import { requireAuth } from "@/lib/auth/middleware";
import { teamScheduleService } from "@/services/server/teamScheduleService";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { user } = authResult;

    const { searchParams } = new URL(request.url);
    const teamId = searchParams.get('team_id');
    const weekStartDate = searchParams.get('week_start_date');

    if (!teamId || !weekStartDate) {
      return NextResponse.json(
        { error: "team_id와 week_start_date는 필수 파라미터입니다." },
        { status: 400 }
      );
    }

    // 팀 멤버(또는 관리자)만 조회 가능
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

import { requireAuth } from "@/lib/auth/middleware";
import { teamScheduleService } from "@/services/server/teamScheduleService";
import { NextRequest, NextResponse } from "next/server";

const MAX_BATCH_USER_IDS = 50;
const WEEK_START_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { user } = authResult;

    const { searchParams } = new URL(request.url);
    const userIdsParam = searchParams.get("user_ids");
    const weekStartDate = searchParams.get("week_start_date");

    if (!userIdsParam || !weekStartDate) {
      return NextResponse.json(
        { error: "user_ids와 week_start_date는 필수 파라미터입니다." },
        { status: 400 }
      );
    }

    if (!WEEK_START_DATE_REGEX.test(weekStartDate)) {
      return NextResponse.json(
        { error: "week_start_date 형식이 올바르지 않습니다." },
        { status: 400 }
      );
    }

    // Parse user_ids from comma-separated string to number array
    const userIds = userIdsParam
      .split(",")
      .map((id) => parseInt(id.trim(), 10))
      .filter((id) => !isNaN(id));

    if (userIds.length === 0 || userIds.length > MAX_BATCH_USER_IDS) {
      return NextResponse.json(
        { error: "유효한 user_ids가 필요합니다." },
        { status: 400 }
      );
    }

    // 관리자가 아니면 같은 팀 멤버(본인 포함)의 시간표만 조회
    let allowedUserIds = userIds;
    if (user.role !== "admin") {
      const teammateIds = await teamScheduleService.filterTeammateUserIds(
        Number(user.userId),
        userIds
      );
      allowedUserIds = userIds.filter((id) => teammateIds.has(id));
    }

    const allowedSchedules =
      await teamScheduleService.getMultipleUserSchedules(
        allowedUserIds,
        weekStartDate
      );
    const scheduleByUserId = new Map(
      allowedSchedules.map((item) => [item.user_id, item])
    );

    // 요청 순서를 유지하고, 권한 없는 id는 시간표 없음으로 돌려줌
    const schedules = userIds.map(
      (id) =>
        scheduleByUserId.get(id) ?? { user_id: id, success: false, schedule: null }
    );

    return NextResponse.json({
      success: true,
      schedules,
      userIds,
      weekStartDate,
    });
  } catch (error) {
    console.error("Error fetching batch team schedules:", error);
    return NextResponse.json(
      { error: "팀 시간표를 가져오는데 실패했습니다." },
      { status: 500 }
    );
  }
}

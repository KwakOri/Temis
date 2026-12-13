import { requireAdmin } from "@/lib/auth/middleware";
import {
  getTimetableOrderTemplateAccess,
  grantTimetableOrderTemplateAccess,
  revokeTimetableOrderTemplateAccess,
  TimetableOrderAccessError,
} from "@/lib/custom-timetable-order-access";
import { isUuid } from "@/lib/custom-thumbnail-order";
import { NextRequest, NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string }> };

const toErrorResponse = (error: unknown, fallback: string) => {
  if (error instanceof TimetableOrderAccessError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
};

const readOrderId = async (context: RouteContext) => {
  const { id } = await context.params;
  if (!isUuid(id)) {
    throw new TimetableOrderAccessError("주문 ID가 유효한 UUID여야 합니다.");
  }
  return id;
};

const readTemplateId = (value: unknown) => {
  if (!isUuid(value)) {
    throw new TimetableOrderAccessError("템플릿 ID가 유효한 UUID여야 합니다.");
  }
  return value;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const adminCheck = await requireAdmin(request);
  if (adminCheck instanceof NextResponse) return adminCheck;

  try {
    const orderId = await readOrderId(context);
    return NextResponse.json(await getTimetableOrderTemplateAccess(orderId));
  } catch (error) {
    return toErrorResponse(error, "시간표 템플릿 권한을 불러오지 못했습니다.");
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  const adminCheck = await requireAdmin(request);
  if (adminCheck instanceof NextResponse) return adminCheck;

  try {
    const orderId = await readOrderId(context);
    const body = (await request.json().catch(() => null)) as {
      templateId?: unknown;
    } | null;
    const templateId = readTemplateId(body?.templateId);

    const adminId = Number(adminCheck.user.userId);
    if (!Number.isInteger(adminId) || adminId <= 0) {
      throw new TimetableOrderAccessError(
        "관리자 사용자 정보가 유효하지 않습니다.",
        401,
      );
    }

    const result = await grantTimetableOrderTemplateAccess(
      orderId,
      templateId,
      adminId,
    );
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error, "시간표 템플릿 권한 부여에 실패했습니다.");
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const adminCheck = await requireAdmin(request);
  if (adminCheck instanceof NextResponse) return adminCheck;

  try {
    const orderId = await readOrderId(context);
    const templateId = readTemplateId(
      new URL(request.url).searchParams.get("templateId"),
    );
    const result = await revokeTimetableOrderTemplateAccess(orderId, templateId);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error, "시간표 템플릿 권한 회수에 실패했습니다.");
  }
}

import { requireAdmin } from "@/lib/auth/middleware";
import { TemplateAccessService } from "@/lib/templates";
import { supabase } from "@/lib/supabase";
import { EmailService } from "@/lib/email";
import { parseExpiresAt } from "@/lib/template-access-expiry";
import { supabaseAdminServer } from "@/lib/supabase-admin-server";
import { NextRequest, NextResponse } from "next/server";

/**
 * 기간제 권한은 공개 템플릿에만 준다. expiresAt 입력을 검사해 저장할 값을 돌려준다.
 * undefined = 입력 없음(바꾸지 않음).
 */
async function resolveExpiresAt(
  templateId: string,
  raw: unknown
): Promise<
  { ok: true; value: string | null | undefined } | { ok: false; error: string }
> {
  if (raw === undefined) return { ok: true, value: undefined };
  const parsed = parseExpiresAt(raw);
  if (!parsed.ok) {
    return { ok: false, error: "만료일 형식이 올바르지 않습니다." };
  }
  if (parsed.value === null) return { ok: true, value: null };

  const { data: template, error } = await supabaseAdminServer
    .from("templates")
    .select("is_public")
    .eq("id", templateId)
    .single();
  if (error || !template) {
    return { ok: false, error: "템플릿을 찾을 수 없습니다." };
  }
  if (!template.is_public) {
    return {
      ok: false,
      error: "기간제 권한은 공개 템플릿에만 줄 수 있습니다.",
    };
  }
  return { ok: true, value: parsed.value };
}

export async function GET(request: NextRequest) {
  const adminCheck = await requireAdmin(request);

  if (adminCheck instanceof NextResponse) {
    return adminCheck;
  }

  try {
    const { searchParams } = new URL(request.url);
    const templateId = searchParams.get("templateId");

    if (!templateId) {
      return NextResponse.json(
        { error: "templateId가 필요합니다." },
        { status: 400 }
      );
    }

    const accessList = await TemplateAccessService.getTemplateAccessList(
      templateId
    );

    return NextResponse.json({
      success: true,
      accessList,
    });
  } catch (error) {
    console.error("Template access fetch error:", error);
    return NextResponse.json(
      { error: "접근 권한 목록 조회 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdmin(request);

  if (adminCheck instanceof NextResponse) {
    return adminCheck;
  }

  try {
    const { user } = adminCheck;
    const body = await request.json();
    const { templateId, userId, accessLevel, templatePlanId, expiresAt } =
      body;

    if (!templateId || !userId || !accessLevel) {
      return NextResponse.json(
        { error: "필수 필드가 누락되었습니다." },
        { status: 400 }
      );
    }

    const expiry = await resolveExpiresAt(templateId, expiresAt);
    if (!expiry.ok) {
      return NextResponse.json({ error: expiry.error }, { status: 400 });
    }

    const access = await TemplateAccessService.grantAccess({
      template_id: templateId,
      user_id: Number(userId),
      access_level: accessLevel,
      granted_by: Number(user.userId),
      template_plan_id: templatePlanId || null,
      expires_at: expiry.value ?? null,
    });

    // 사용자 정보와 템플릿 정보를 가져와서 메일 발송
    try {
      // 사용자 정보 조회
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('name, email')
        .eq('id', userId)
        .single();

      if (userError || !userData) {
        console.error('사용자 정보 조회 실패:', userError);
      } else {
        // 템플릿 정보 조회
        const { data: templateData, error: templateError } = await supabase
          .from('templates')
          .select('name')
          .eq('id', templateId)
          .single();

        if (templateError || !templateData) {
          console.error('템플릿 정보 조회 실패:', templateError);
        } else {
          // 메일 발송 (EmailService 직접 호출)
          try {
            const emailSent = await EmailService.sendTemplateAccessGrantedEmail(
              userData.email,
              userData.name || '고객',
              templateData.name
            );

            if (!emailSent) {
              console.error('권한 부여 알림 메일 발송 실패');
            }
          } catch (emailError) {
            console.error('메일 발송 요청 실패:', emailError);
          }
        }
      }
    } catch (emailError) {
      console.error('메일 발송 중 오류:', emailError);
      // 메일 발송 실패는 전체 작업을 중단하지 않음
    }

    return NextResponse.json({
      success: true,
      message: "접근 권한이 부여되었습니다.",
      access,
    });
  } catch (error) {
    console.error("Template access grant error:", error);
    return NextResponse.json(
      { error: "접근 권한 부여 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const adminCheck = await requireAdmin(request);

  if (adminCheck instanceof NextResponse) {
    return adminCheck;
  }

  try {
    const body = await request.json();
    const { templateId, userId, accessLevel, templatePlanId, expiresAt } =
      body;

    if (!templateId || !userId || !accessLevel) {
      return NextResponse.json(
        { error: "필수 필드가 누락되었습니다." },
        { status: 400 }
      );
    }

    const expiry = await resolveExpiresAt(templateId, expiresAt);
    if (!expiry.ok) {
      return NextResponse.json({ error: expiry.error }, { status: 400 });
    }

    const access = await TemplateAccessService.updateAccess(
      templateId,
      Number(userId),
      accessLevel,
      templatePlanId,
      expiry.value
    );

    return NextResponse.json({
      success: true,
      message: "접근 권한이 수정되었습니다.",
      access,
    });
  } catch (error) {
    console.error("Template access update error:", error);
    return NextResponse.json(
      { error: "접근 권한 수정 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const adminCheck = await requireAdmin(request);

  if (adminCheck instanceof NextResponse) {
    return adminCheck;
  }

  try {
    const { searchParams } = new URL(request.url);
    const templateId = searchParams.get("templateId");
    const userId = searchParams.get("userId");

    if (!templateId || !userId) {
      return NextResponse.json(
        { error: "templateId와 userId가 필요합니다." },
        { status: 400 }
      );
    }

    await TemplateAccessService.revokeAccess(templateId, Number(userId));

    return NextResponse.json({
      success: true,
      message: "접근 권한이 제거되었습니다.",
    });
  } catch (error) {
    console.error("Template access revoke error:", error);
    return NextResponse.json(
      { error: "접근 권한 제거 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

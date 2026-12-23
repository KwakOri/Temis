import { activeTemplateAccessFilter } from "@/lib/template-access-expiry";
import { JWTPayload } from "@/lib/auth/jwt";
import { Tables, TablesInsert, TablesUpdate } from "@/types/supabase";
// This module is only imported from server API routes (never bundled into the
// browser). It uses the service-role client so template_access/templates reads
// don't depend on anon/authenticated table grants, which step 9 revokes.
import { supabaseAdminServer as supabase } from "@/lib/supabase-admin-server";

type Template = Tables<"templates">;
type TemplateAccess = Tables<"template_access">;
type User = Tables<"users">;
type TemplateInsert = TablesInsert<"templates">;
type TemplateUpdate = TablesUpdate<"templates">;
type TemplateAccessInsert = TablesInsert<"template_access">;
type TemplateAccessUpdate = TablesUpdate<"template_access">;
type AccessLevel = TemplateAccess["access_level"];

interface TemplateAccessWithUser extends TemplateAccess {
  users?: User;
}


/**
 * 템플릿 관리 서비스
 */
export class TemplateService {
  /**
   * 템플릿 생성
   */
  static async create(templateData: TemplateInsert): Promise<Template> {
    try {
      const { data, error } = await supabase
        .from("templates")
        .insert([templateData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error("Error creating template:", error);
      throw new Error("템플릿 생성 중 오류가 발생했습니다.");
    }
  }

  /**
   * 템플릿 조회 (ID)
   */
  static async findById(id: string): Promise<Template | null> {
    try {
      const { data, error } = await supabase
        .from("templates")
        .select("*")
        .eq("id", id)
        .single();

      if (error) {
        if (error.code === "PGRST116") return null;
        throw error;
      }

      return data;
    } catch (error) {
      console.error("Error finding template:", error);
      throw new Error("템플릿 조회 중 오류가 발생했습니다.");
    }
  }

  /**
   * 템플릿 업데이트
   */
  static async update(id: string, updates: TemplateUpdate): Promise<Template> {
    try {
      const { data, error } = await supabase
        .from("templates")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error("Error updating template:", error);
      throw new Error("템플릿 업데이트 중 오류가 발생했습니다.");
    }
  }

  /**
   * 템플릿 삭제
   */
  static async delete(id: string): Promise<boolean> {
    try {
      const { error } = await supabase.from("templates").delete().eq("id", id);

      if (error) throw error;
      return true;
    } catch (error) {
      console.error("Error deleting template:", error);
      throw new Error("템플릿 삭제 중 오류가 발생했습니다.");
    }
  }

  /**
   * 템플릿 접근 권한 확인
   */
  static async hasAccess(templateId: string, userId: string): Promise<boolean> {
    try {
      // Parameter validation
      if (!templateId || !userId) {
        return false;
      }

      const numericUserId = Number(userId);
      if (Number.isNaN(numericUserId)) {
        return false;
      }

      // Validate templateId is a UUID format
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(templateId)) {
        return false;
      }

      // 1. 템플릿이 발행 상태인지 확인한다.
      // is_public은 상품 분류(일반 판매/개인 맞춤)일 뿐 이용 권한이 아니므로
      // 여기서 즉시 접근을 허용하지 않는다. 이용 권한은 template_access와
      // template_artists 연결로만 판정한다.
      const { data: templateData, error: templateError } = await supabase
        .from("templates")
        .select("status")
        .eq("id", templateId)
        .single();

      if (templateError) {
        return false;
      }

      if (templateData?.status !== "published") {
        return false;
      }

      // 2. template_access 테이블에서 권한 확인
      const { data: accessData, error: accessError } = await supabase
        .from("template_access")
        .select("id")
        .eq("template_id", templateId)
        .eq("user_id", numericUserId)
        .or(activeTemplateAccessFilter())
        .limit(1);

      if (accessError) {
        return false;
      }

      if (accessData && accessData.length > 0) {
        return true;
      }

      // 3. 템플릿에 연결된 작가 계정인지 확인
      const { data: linkedArtistData, error: linkedArtistError } = await supabase
        .from("template_artists")
        .select(
          `
          id,
          artists!inner(user_id)
        `
        )
        .eq("template_id", templateId)
        .eq("artists.user_id", numericUserId)
        .limit(1);

      if (linkedArtistError) {
        return false;
      }

      return Boolean(linkedArtistData && linkedArtistData.length > 0);
    } catch (error) {
      console.error("Error checking template access:", error);
      return false;
    }
  }

  /**
   * 공통 이용 권한 판정 (관리자 우회 포함).
   * `/api/template-access`와 사용자 실행 API가 동일한 판정 경로를 쓰도록 공유한다.
   */
  static async resolveEntitlement(
    templateId: string,
    user: Pick<JWTPayload, "userId" | "email" | "role">
  ): Promise<{
    hasAccess: boolean;
    isAdmin: boolean;
    reason: "admin_access" | "template_access" | "no_access";
  }> {
    const adminEmails =
      process.env.ADMIN_EMAILS?.split(",").map((email) => email.trim()) || [];
    const isAdmin =
      user.role === "admin" ||
      Boolean(user.email && adminEmails.includes(user.email));

    if (isAdmin) {
      return { hasAccess: true, isAdmin: true, reason: "admin_access" };
    }

    const hasAccess = await TemplateService.hasAccess(
      templateId,
      String(user.userId)
    );

    return {
      hasAccess,
      isAdmin: false,
      reason: hasAccess ? "template_access" : "no_access",
    };
  }
}

/**
 * 템플릿 접근 권한 관리 서비스
 */
export class TemplateAccessService {
  /**
   * 접근 권한 부여
   */
  static async grantAccess(
    accessData: TemplateAccessInsert
  ): Promise<TemplateAccess> {
    try {
      const { data, error } = await supabase
        .from("template_access")
        .insert([accessData])
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error("Error granting template access:", error);
      throw new Error("템플릿 접근 권한 부여 중 오류가 발생했습니다.");
    }
  }

  /**
   * 접근 권한 조회
   */
  static async getAccess(
    templateId: string,
    userId: number
  ): Promise<TemplateAccess | null> {
    try {
      const { data, error } = await supabase
        .from("template_access")
        .select("*")
        .eq("template_id", templateId)
        .eq("user_id", userId)
        .single();

      if (error) {
        if (error.code === "PGRST116") return null;
        throw error;
      }

      return data;
    } catch (error) {
      console.error("Error getting template access:", error);
      throw new Error("템플릿 접근 권한 조회 중 오류가 발생했습니다.");
    }
  }

  /**
   * 템플릿의 모든 접근 권한 조회
   */
  static async getTemplateAccessList(
    templateId: string
  ): Promise<TemplateAccessWithUser[]> {
    try {
      const { data, error } = await supabase
        .from("template_access")
        .select(
          `
          *,
          user:users!user_id(*)
        `
        )
        .eq("template_id", templateId)
        .order("granted_at", { ascending: false });

      if (error) throw error;
      return data;
    } catch (error) {
      console.error("Error getting template access list:", error);
      throw new Error("템플릿 접근 권한 목록 조회 중 오류가 발생했습니다.");
    }
  }

  /**
   * 접근 권한 수정
   */
  static async updateAccess(
    templateId: string,
    userId: number,
    accessLevel: AccessLevel,
    templatePlanId?: string | null,
    expiresAt?: string | null
  ): Promise<TemplateAccess> {
    try {
      const updateData: TemplateAccessUpdate = { access_level: accessLevel };

      // expiresAt이 주어지면 이용 기간도 바꾼다(null = 영구)
      if (expiresAt !== undefined) {
        updateData.expires_at = expiresAt;
      }

      // template_plan_id가 제공되면 업데이트에 포함
      if (templatePlanId !== undefined) {
        updateData.template_plan_id = templatePlanId;
      }

      const { data, error } = await supabase
        .from("template_access")
        .update(updateData)
        .eq("template_id", templateId)
        .eq("user_id", userId)
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error("Error updating template access:", error);
      throw new Error("템플릿 접근 권한 수정 중 오류가 발생했습니다.");
    }
  }

  /**
   * 접근 권한 제거
   */
  static async revokeAccess(
    templateId: string,
    userId: number
  ): Promise<boolean> {
    try {
      const { error } = await supabase
        .from("template_access")
        .delete()
        .eq("template_id", templateId)
        .eq("user_id", userId);

      if (error) throw error;
      return true;
    } catch (error) {
      console.error("Error revoking template access:", error);
      throw new Error("템플릿 접근 권한 제거 중 오류가 발생했습니다.");
    }
  }

  /**
   * 대량 접근 권한 부여
   */
  static async grantBulkAccess(
    templateId: string,
    userIds: number[],
    accessLevel: AccessLevel = "read",
    grantedBy: number
  ): Promise<TemplateAccess[]> {
    try {
      const accessData: TemplateAccessInsert[] = userIds.map((userId) => ({
        template_id: templateId,
        user_id: userId,
        access_level: accessLevel,
        granted_by: grantedBy,
      }));

      const { data, error } = await supabase
        .from("template_access")
        .insert(accessData)
        .select();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error("Error granting bulk template access:", error);
      throw new Error("대량 템플릿 접근 권한 부여 중 오류가 발생했습니다.");
    }
  }
}

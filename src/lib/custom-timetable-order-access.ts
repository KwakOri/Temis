import { supabaseAdminServer } from "@/lib/supabase-admin-server";
import type {
  TimetableAccessTemplateEngine,
  TimetableOrderAccessTemplate,
  TimetableOrderTemplateAccess,
  TimetableOrderTemplateAccessResponse,
  TimetableOrderTemplateCandidate,
} from "@/types/customTimetableOrderAccess";

/**
 * Template access granted from a timetable custom order detail.
 *
 * Grantable templates are private, published timetable templates: Studio
 * timetables with a published document, or legacy (Figma) templates, which are
 * all timetables. Access is written to the shared `template_access` table, the
 * same entitlement the template-access admin screen manages.
 */

export class TimetableOrderAccessError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "TimetableOrderAccessError";
    this.status = status;
  }
}

const TEMPLATE_COLUMNS =
  "id, name, description, thumbnail_url, status, template_kind, template_engine, is_public, is_shop_visible, updated_at";

interface StoredTemplate {
  id: string;
  name: string;
  description: string | null;
  thumbnail_url: string | null;
  status: string | null;
  template_kind: string | null;
  template_engine: string | null;
  is_public: boolean | null;
  is_shop_visible: boolean | null;
  updated_at: string | null;
}

const getEngine = (
  template: StoredTemplate,
): TimetableAccessTemplateEngine | null => {
  if (template.template_engine === "studio") {
    return template.template_kind === "timetable" ? "studio" : null;
  }
  // Legacy templates have no kind; every legacy template is a timetable.
  return template.template_kind == null ? "legacy" : null;
};

const isGrantableShape = (template: StoredTemplate) =>
  getEngine(template) !== null &&
  template.status === "published" &&
  !template.is_public &&
  !template.is_shop_visible;

const toTemplate = (
  template: StoredTemplate,
): TimetableOrderAccessTemplate => ({
  id: template.id,
  name: template.name,
  description: template.description,
  thumbnail_url: template.thumbnail_url,
  engine: getEngine(template) ?? "legacy",
  updated_at: template.updated_at,
});

const getPublishedStudioTemplateIds = async (templateIds: string[]) => {
  if (templateIds.length === 0) return new Set<string>();
  const { data, error } = await supabaseAdminServer
    .from("template_studio_documents")
    .select("template_id")
    .in("template_id", templateIds)
    .not("published_revision_no", "is", null);
  if (error) throw error;
  return new Set((data ?? []).map((document) => document.template_id));
};

const getOrderUserId = async (orderId: string): Promise<number> => {
  const { data, error } = await supabaseAdminServer
    .from("custom_timetable_orders")
    .select("id, user_id")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new TimetableOrderAccessError("주문을 찾을 수 없습니다.", 404);
  }
  if (data.user_id == null) {
    throw new TimetableOrderAccessError(
      "주문에 연결된 회원이 없어 권한을 줄 수 없습니다.",
      409,
    );
  }
  return Number(data.user_id);
};

const listGrantableTemplates = async (): Promise<StoredTemplate[]> => {
  const { data, error } = await supabaseAdminServer
    .from("templates")
    .select(TEMPLATE_COLUMNS)
    .eq("status", "published")
    .eq("is_public", false)
    .eq("is_shop_visible", false)
    .order("updated_at", { ascending: false });
  if (error) throw error;

  const rows = ((data ?? []) as StoredTemplate[]).filter(isGrantableShape);
  const studioIds = rows
    .filter((template) => getEngine(template) === "studio")
    .map((template) => template.id);
  const published = await getPublishedStudioTemplateIds(studioIds);
  return rows.filter(
    (template) =>
      getEngine(template) === "legacy" || published.has(template.id),
  );
};

const getCompletedPurchaseTemplateIds = async (
  userId: number,
  templateIds: string[],
) => {
  if (templateIds.length === 0) return new Set<string>();
  const { data, error } = await supabaseAdminServer
    .from("template_purchase_requests")
    .select("template_id")
    .eq("user_id", userId)
    .eq("status", "completed")
    .in("template_id", templateIds);
  if (error) throw error;
  return new Set((data ?? []).map((row) => row.template_id));
};

const listUserTimetableAccesses = async (
  userId: number,
): Promise<TimetableOrderTemplateAccess[]> => {
  const { data: accessRows, error: accessError } = await supabaseAdminServer
    .from("template_access")
    .select(
      "id, template_id, user_id, access_level, granted_by, granted_at, template_plan_id",
    )
    .eq("user_id", userId)
    .order("granted_at", { ascending: false });
  if (accessError) throw accessError;
  if (!accessRows || accessRows.length === 0) return [];

  const templateIds = [...new Set(accessRows.map((row) => row.template_id))];
  const [{ data: templates, error: templateError }, purchased] =
    await Promise.all([
      supabaseAdminServer
        .from("templates")
        .select(TEMPLATE_COLUMNS)
        .in("id", templateIds),
      getCompletedPurchaseTemplateIds(userId, templateIds),
    ]);
  if (templateError) throw templateError;

  const templateMap = new Map(
    ((templates ?? []) as StoredTemplate[])
      .filter((template) => getEngine(template) !== null)
      .map((template) => [template.id, template]),
  );

  return accessRows
    .filter((row) => templateMap.has(row.template_id))
    .map((row) => ({
      id: row.id,
      template_id: row.template_id,
      user_id: row.user_id,
      access_level: row.access_level,
      granted_by: row.granted_by,
      granted_at: row.granted_at,
      is_purchase:
        row.template_plan_id != null || purchased.has(row.template_id),
      template: toTemplate(templateMap.get(row.template_id)!),
    }));
};

export const getTimetableOrderTemplateAccess = async (
  orderId: string,
): Promise<TimetableOrderTemplateAccessResponse> => {
  const userId = await getOrderUserId(orderId);
  const [accesses, templates] = await Promise.all([
    listUserTimetableAccesses(userId),
    listGrantableTemplates(),
  ]);

  const templateIds = templates.map((template) => template.id);
  const accessCounts = new Map<string, number>();
  if (templateIds.length > 0) {
    const { data, error } = await supabaseAdminServer
      .from("template_access")
      .select("template_id")
      .in("template_id", templateIds);
    if (error) throw error;
    for (const row of data ?? []) {
      accessCounts.set(
        row.template_id,
        (accessCounts.get(row.template_id) ?? 0) + 1,
      );
    }
  }

  const candidates: TimetableOrderTemplateCandidate[] = templates.map(
    (template) => ({
      ...toTemplate(template),
      existing_access_count: accessCounts.get(template.id) ?? 0,
    }),
  );

  return { orderId, userId, accesses, candidates };
};

export const grantTimetableOrderTemplateAccess = async (
  orderId: string,
  templateId: string,
  adminId: number,
): Promise<{ access: TimetableOrderTemplateAccess; alreadyGranted: boolean }> => {
  const userId = await getOrderUserId(orderId);

  const { data: template, error: templateError } = await supabaseAdminServer
    .from("templates")
    .select(TEMPLATE_COLUMNS)
    .eq("id", templateId)
    .maybeSingle();
  if (templateError) throw templateError;
  if (!template) {
    throw new TimetableOrderAccessError("템플릿을 찾을 수 없습니다.", 404);
  }
  const storedTemplate = template as StoredTemplate;
  if (!isGrantableShape(storedTemplate)) {
    throw new TimetableOrderAccessError(
      "비공개로 게시된 시간표 템플릿만 권한을 줄 수 있습니다.",
      409,
    );
  }
  if (getEngine(storedTemplate) === "studio") {
    const published = await getPublishedStudioTemplateIds([templateId]);
    if (!published.has(templateId)) {
      throw new TimetableOrderAccessError(
        "게시된 에디터 문서가 없는 템플릿입니다.",
        409,
      );
    }
  }

  const { data: existing, error: existingError } = await supabaseAdminServer
    .from("template_access")
    .select("id, access_level, template_plan_id")
    .eq("template_id", templateId)
    .eq("user_id", userId)
    .maybeSingle();
  if (existingError) throw existingError;

  let alreadyGranted = false;
  if (!existing) {
    const { error } = await supabaseAdminServer.from("template_access").insert({
      template_id: templateId,
      user_id: userId,
      access_level: "write",
      granted_by: adminId,
      template_plan_id: null,
    });
    // A concurrent grant for the same user/template already satisfies this.
    if (error && error.code !== "23505") throw error;
    alreadyGranted = error?.code === "23505";
  } else if (existing.template_plan_id == null) {
    if (existing.access_level === "write") {
      alreadyGranted = true;
    } else {
      const { error } = await supabaseAdminServer
        .from("template_access")
        .update({
          access_level: "write",
          granted_by: adminId,
          granted_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      if (error) throw error;
    }
  } else {
    // Purchase-derived access keeps its plan and provenance untouched.
    alreadyGranted = true;
  }

  const accesses = await listUserTimetableAccesses(userId);
  const access = accesses.find((row) => row.template_id === templateId);
  if (!access) throw new Error("granted template access was not found");
  return { access, alreadyGranted };
};

export const revokeTimetableOrderTemplateAccess = async (
  orderId: string,
  templateId: string,
): Promise<{ accessDeleted: boolean }> => {
  const userId = await getOrderUserId(orderId);

  const { data: existing, error: existingError } = await supabaseAdminServer
    .from("template_access")
    .select("id, template_plan_id")
    .eq("template_id", templateId)
    .eq("user_id", userId)
    .maybeSingle();
  if (existingError) throw existingError;
  if (!existing) return { accessDeleted: false };

  const purchased = await getCompletedPurchaseTemplateIds(userId, [templateId]);
  if (existing.template_plan_id != null || purchased.has(templateId)) {
    throw new TimetableOrderAccessError(
      "구매로 받은 권한은 주문 상세에서 회수할 수 없습니다.",
      409,
    );
  }

  const { data: deleted, error } = await supabaseAdminServer
    .from("template_access")
    .delete()
    .eq("id", existing.id)
    .is("template_plan_id", null)
    .select("id");
  if (error) throw error;
  return { accessDeleted: (deleted ?? []).length > 0 };
};

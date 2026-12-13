import { requireAdmin } from "@/lib/auth/middleware";
import { supabaseAdminServer } from "@/lib/supabase-admin-server";
import { NextRequest, NextResponse } from "next/server";

const MAX_LIMIT = 100;

// GET /api/admin/purchase-requests
//   ?status=pending|processed  상태로 거르기(processed = 완료·거절)
//   ?limit=20&offset=0         페이지 나누기(limit이 없으면 전체)
//   ?countOnly=1               목록 없이 개수만
export async function GET(request: NextRequest) {
  const adminCheck = await requireAdmin(request);

  if (adminCheck instanceof NextResponse) {
    return adminCheck;
  }

  const params = request.nextUrl.searchParams;
  const status = params.get("status");
  if (status && status !== "pending" && status !== "processed") {
    return NextResponse.json(
      { error: "status는 pending 또는 processed여야 합니다." },
      { status: 400 }
    );
  }
  const rawLimit = params.get("limit");
  const limit = rawLimit
    ? Math.min(Math.max(Number.parseInt(rawLimit, 10) || 1, 1), MAX_LIMIT)
    : null;
  const offset = Math.max(Number.parseInt(params.get("offset") ?? "0", 10) || 0, 0);
  const countOnly = params.get("countOnly") === "1";

  try {
    if (countOnly) {
      let countQuery = supabaseAdminServer
        .from("template_purchase_requests")
        .select("id", { count: "exact", head: true });
      if (status === "pending") countQuery = countQuery.eq("status", "pending");
      if (status === "processed") countQuery = countQuery.neq("status", "pending");
      const { count, error } = await countQuery;
      if (error) throw error;
      return NextResponse.json({ success: true, total: count ?? 0 });
    }

    let query = supabaseAdminServer
      .from("template_purchase_requests")
      .select(
        `
        *,
        template:templates(id, name),
        template_plan:template_plans(*),
        user:users(id, name, email)
      `,
        { count: "exact" }
      )
      .order("created_at", { ascending: false });
    if (status === "pending") query = query.eq("status", "pending");
    if (status === "processed") query = query.neq("status", "pending");
    if (limit !== null) query = query.range(offset, offset + limit - 1);

    const { data, error, count } = await query;

    if (error) {
      throw error;
    }

    return NextResponse.json({
      success: true,
      requests: data ?? [],
      total: count ?? data?.length ?? 0,
    });
  } catch (error) {
    console.error("Purchase requests fetch error:", error);
    return NextResponse.json(
      { error: "구매 요청을 가져오는데 실패했습니다." },
      { status: 500 }
    );
  }
}

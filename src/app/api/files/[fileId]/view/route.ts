import { isAdmin } from "@/lib/auth/admin";
import { getCurrentUserId } from "@/lib/auth/jwt";
import { isSafeInlineMimeType, normalizeMimeType } from "@/lib/file-utils";
import { createPresignedDownloadUrl } from "@/lib/r2";
import { supabase } from "@/lib/supabase";
import { NextRequest, NextResponse } from "next/server";

// 손님 주문 파일(캐릭터·참고 이미지)을 공개 R2 주소 대신 여는 경로.
// 올린 사람, 그 주문의 주인, 관리자만 열 수 있고, 짧게 유효한 R2 서명 URL로
// 보낸다. 래스터 이미지·PDF만 inline이고 나머지는 내려받기로만 열린다.

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNED_URL_EXPIRES_IN = 5 * 60;

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};

function buildContentDisposition(
  type: "inline" | "attachment",
  fileName: string
): string {
  const asciiFallback = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${type}; filename="${asciiFallback || "file"}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> }
) {
  const userId = await getCurrentUserId(request);
  if (!userId) {
    return NextResponse.json(
      { error: "로그인이 필요합니다." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const { fileId } = await params;
  if (!UUID_PATTERN.test(fileId)) {
    return NextResponse.json(
      { error: "파일을 찾을 수 없습니다." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const { data: file, error } = await supabase
      .from("files")
      .select("id, file_key, original_name, mime_type, created_by, order_id")
      .eq("id", fileId)
      .maybeSingle();

    if (error || !file) {
      return NextResponse.json(
        { error: "파일을 찾을 수 없습니다." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    let allowed = Number(file.created_by) === userId;

    if (!allowed && file.order_id) {
      const { data: order } = await supabase
        .from("custom_timetable_orders")
        .select("id")
        .eq("id", file.order_id)
        .eq("user_id", userId)
        .maybeSingle();
      allowed = !!order;
    }

    if (!allowed) {
      allowed = await isAdmin(userId);
    }

    if (!allowed) {
      // 남의 파일 존재 여부를 알 수 없게 404로 답한다.
      return NextResponse.json(
        { error: "파일을 찾을 수 없습니다." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const mimeType = normalizeMimeType(file.mime_type);
    const inline = isSafeInlineMimeType(mimeType);
    const signedUrl = await createPresignedDownloadUrl(file.file_key, {
      expiresIn: SIGNED_URL_EXPIRES_IN,
      responseContentType: inline ? mimeType : "application/octet-stream",
      responseContentDisposition: buildContentDisposition(
        inline ? "inline" : "attachment",
        file.original_name || "file"
      ),
    });

    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    console.error("File view error:", error);
    return NextResponse.json(
      { error: "파일을 열 수 없습니다." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

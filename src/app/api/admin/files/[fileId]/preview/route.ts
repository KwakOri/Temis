import { isSafeInlineMimeType, normalizeMimeType } from "@/lib/file-utils";
import { downloadFileFromR2 } from "@/lib/r2";
import { supabase } from "@/lib/supabase";
import { verifySessionToken } from "@/lib/auth/session";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";


export async function GET(
  _request: Request,
  { params }: { params: Promise<{ fileId: string }> }
) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("token")?.value;

    if (!token) {
      return NextResponse.json(
        { error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    // 세션 검증 (DB 사용자 존재·token_version, role은 DB 현재 값)
    const decoded = await verifySessionToken(token);
    if (!decoded) {
      return NextResponse.json({ error: "유효하지 않은 인증 토큰입니다." }, { status: 401 });
    }

    if (decoded.role !== "admin") {
      return NextResponse.json(
        { error: "관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const { fileId } = await params;

    const { data: file, error } = await supabase
      .from("files")
      .select("*")
      .eq("id", fileId)
      .single();

    if (error || !file) {
      return NextResponse.json(
        { error: "파일을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    try {
      const { buffer, contentType, contentLength } = await downloadFileFromR2(
        file.file_key
      );

      // 래스터 이미지·PDF만 inline으로 보여 주고, 그 밖의 형식(HTML·SVG 등)은
      // 관리자 세션이 있는 temis.kr 출처에서 실행되지 않도록 내려받기로만 보낸다.
      const mimeType = normalizeMimeType(contentType);
      const inline = isSafeInlineMimeType(mimeType);
      const isPdf = mimeType === "application/pdf";
      const fileName = encodeURIComponent(file.original_name || "file");

      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": inline ? mimeType : "application/octet-stream",
          "Content-Length": contentLength.toString(),
          "Content-Disposition": `${
            inline ? "inline" : "attachment"
          }; filename="${fileName}"; filename*=UTF-8''${fileName}`,
          "Cache-Control": "private, no-cache",
          "X-Content-Type-Options": "nosniff",
          // 이미지·내려받기 응답은 sandbox로 출처를 떼어 낸다. 브라우저 PDF
          // 뷰어는 CSP sandbox 문서에서 열리지 않으므로 PDF에는 붙이지 않는다
          // (PDF 뷰어는 페이지 출처의 스크립트를 실행하지 않음).
          ...(isPdf
            ? {}
            : {
                "Content-Security-Policy":
                  "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
              }),
        },
      });
    } catch (downloadError) {
      console.error("File preview error:", downloadError);
      return NextResponse.json(
        { error: "파일 미리보기에 실패했습니다." },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("File preview error:", error);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

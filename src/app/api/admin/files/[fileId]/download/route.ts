import { supabase } from "@/lib/supabase";
import { downloadFileFromR2 } from "@/lib/r2";
import { verifySessionToken } from "@/lib/auth/session";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";


export async function GET(
  request: Request,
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
    
    // 관리자 권한 확인
    if (decoded.role !== 'admin') {
      return NextResponse.json(
        { error: "관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    const { fileId } = await params;

    // 파일 정보 조회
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

    // Cloudflare R2에서 파일 다운로드
    try {
      const { buffer, contentLength } = await downloadFileFromR2(file.file_key);

      // Buffer를 Uint8Array로 변환 (Next.js 15 호환)
      // 저장된 Content-Type(손님이 정한 값)을 쓰지 않고 내려받기 전용으로 보낸다.
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': contentLength.toString(),
          'Content-Disposition': `attachment; filename="${encodeURIComponent(file.original_name)}"`,
          'Cache-Control': 'private, no-cache',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      });
    } catch (downloadError) {
      console.error('File download error:', downloadError);
      return NextResponse.json(
        { error: "파일 다운로드에 실패했습니다." },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("File download error:", error);
    return NextResponse.json(
      { error: "서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
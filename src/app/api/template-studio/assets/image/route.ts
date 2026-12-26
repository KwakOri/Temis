import { downloadFileFromR2 } from "@/lib/r2";
import { NextRequest, NextResponse } from "next/server";

// 템플릿 PNG 내보내기에서 fetch로 받아 data URL로 바꿀 때만 쓰는 프록시.
// 인증 없이 temis.kr 출처로 응답하므로, 문서로 열려도 스크립트가 돌지 않게
// 형식을 제한하고 sandbox CSP·nosniff를 붙인다.
const MAX_PROXY_BYTES = 25 * 1024 * 1024;
const RASTER_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
]);
const SVG_TYPE = "image/svg+xml";
// 손님 주문 파일은 이 공개 프록시로 내보내지 않는다.
const BLOCKED_KEY_PREFIXES = ["uploads/custom-orders/"];

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  // 이 응답을 브라우저가 문서로 열어도(SVG 등) 스크립트·외부 요청을 막는다.
  // fetch()로 blob을 받는 정상 사용에는 영향이 없다.
  "Content-Security-Policy":
    "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
  "Cross-Origin-Resource-Policy": "same-origin",
};

const normalizePath = (value: string): string => {
  const normalized = value.trim();
  if (!normalized || normalized === "/") return "";
  return `/${normalized.replace(/^\/+|\/+$/g, "")}`;
};

const resolveR2ObjectKey = (rawUrl: string): string | null => {
  const publicUrl =
    process.env.NEXT_PUBLIC_CLOUDFLARE_R2_PUBLIC_URL ||
    process.env.CLOUDFLARE_R2_PUBLIC_URL;
  if (!publicUrl) return null;

  let requested: URL;
  let configured: URL;
  try {
    requested = new URL(rawUrl);
    configured = new URL(publicUrl);
  } catch {
    return null;
  }

  if (requested.origin !== configured.origin) return null;

  const basePath = normalizePath(configured.pathname);
  let requestedPath: string;
  try {
    requestedPath = decodeURIComponent(requested.pathname);
  } catch {
    return null;
  }
  if (basePath && !requestedPath.startsWith(`${basePath}/`)) return null;

  const key = requestedPath.slice(basePath.length).replace(/^\/+/, "");
  return key && !key.includes("..") ? key : null;
};

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url")?.trim();
  if (!rawUrl) {
    return NextResponse.json(
      { error: "이미지 URL이 필요합니다." },
      { status: 400 },
    );
  }

  const objectKey = resolveR2ObjectKey(rawUrl);
  if (
    !objectKey ||
    BLOCKED_KEY_PREFIXES.some((prefix) => objectKey.startsWith(prefix))
  ) {
    return NextResponse.json(
      { error: "허용되지 않은 이미지 URL입니다." },
      { status: 400 },
    );
  }

  try {
    const { buffer, contentType, contentLength } = await downloadFileFromR2(
      objectKey,
      MAX_PROXY_BYTES,
    );
    const mimeType = contentType.split(";")[0].trim().toLowerCase();
    const isSvg = mimeType === SVG_TYPE;
    if (!RASTER_IMAGE_TYPES.has(mimeType) && !isSvg) {
      return NextResponse.json(
        { error: "이미지 파일만 불러올 수 있습니다." },
        { status: 415, headers: SECURITY_HEADERS },
      );
    }

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        ...SECURITY_HEADERS,
        "Cache-Control": "private, max-age=300",
        "Content-Length": String(contentLength),
        "Content-Type": mimeType,
        // SVG는 주소를 직접 열어도 문서로 렌더링하지 않고 내려받게 한다.
        ...(isSvg ? { "Content-Disposition": "attachment" } : {}),
      },
    });
  } catch (error) {
    console.error("Template Studio image proxy error:", error);
    return NextResponse.json(
      { error: "이미지를 불러오지 못했습니다." },
      { status: 502 },
    );
  }
}

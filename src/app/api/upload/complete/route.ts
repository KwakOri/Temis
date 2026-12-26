import { getCurrentUserId, verifyJWT, type JWTPayload } from "@/lib/auth/jwt";
import {
  getFileViewUrl,
  getUploadValidationOptions,
  isUploadType,
  matchesMagicBytes,
  normalizeMimeType,
  validateFiles,
  type UploadFileMetadata,
  type UploadType,
} from "@/lib/file-utils";
import { supabase } from "@/lib/supabase";
import {
  deleteFileFromR2,
  getFileMetadataFromR2,
  readFileHeadFromR2,
} from "@/lib/r2";
import { NextRequest, NextResponse } from "next/server";

interface CompleteUploadRequest {
  uploads: { token: string }[];
}

interface VerifiedUpload extends UploadFileMetadata {
  fileKey: string;
  uploadType: UploadType;
}

function parseCompleteRequest(body: unknown): CompleteUploadRequest | null {
  if (!body || typeof body !== "object") {
    return null;
  }

  const { uploads } = body as Partial<CompleteUploadRequest>;
  if (!Array.isArray(uploads)) {
    return null;
  }

  const normalizedUploads = uploads
    .filter((upload) => upload && typeof upload === "object")
    .map((upload) => ({
      token: String((upload as { token?: string }).token || ""),
    }));

  if (
    normalizedUploads.length !== uploads.length ||
    normalizedUploads.some((upload) => !upload.token)
  ) {
    return null;
  }

  return {
    uploads: normalizedUploads,
  };
}

function readUploadToken(
  payload: JWTPayload,
  userId: number
): VerifiedUpload | null {
  const uploadType =
    typeof payload.uploadType === "string" && isUploadType(payload.uploadType)
      ? payload.uploadType
      : null;

  if (
    payload.purpose !== "r2-upload" ||
    Number(payload.userId) !== userId ||
    typeof payload.fileKey !== "string" ||
    typeof payload.originalName !== "string" ||
    typeof payload.mimeType !== "string" ||
    typeof payload.fileSize !== "number" ||
    !uploadType
  ) {
    return null;
  }

  return {
    fileKey: payload.fileKey,
    name: payload.originalName,
    size: payload.fileSize,
    type: payload.mimeType,
    uploadType,
  };
}

class UploadVerificationError extends Error {}

async function verifyR2Object(upload: VerifiedUpload): Promise<void> {
  const metadata = await getFileMetadataFromR2(upload.fileKey);
  if (metadata.contentLength !== upload.size) {
    throw new UploadVerificationError("업로드된 파일 크기가 요청 정보와 일치하지 않습니다.");
  }

  // Content-Type이 비어 있어도 통과시키지 않는다(신고한 형식과 같아야 함).
  const uploadedType = normalizeMimeType(metadata.contentType);
  if (uploadedType !== normalizeMimeType(upload.type)) {
    throw new UploadVerificationError("업로드된 파일 형식이 요청 정보와 일치하지 않습니다.");
  }

  // 실제 내용이 신고한 형식인지(예: image/png로 올린 HTML) 매직 바이트로 확인
  const head = await readFileHeadFromR2(upload.fileKey, 16);
  if (!matchesMagicBytes(head, upload.type)) {
    throw new UploadVerificationError("업로드된 파일 내용이 형식과 일치하지 않습니다.");
  }
}

export async function POST(request: NextRequest) {
  const uploadedFileKeys: string[] = [];

  try {
    const userId = await getCurrentUserId(request);
    if (!userId) {
      return NextResponse.json(
        { error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const completeRequest = parseCompleteRequest(await request.json());
    if (!completeRequest || completeRequest.uploads.length === 0) {
      return NextResponse.json(
        { error: "완료할 업로드 정보가 없습니다." },
        { status: 400 }
      );
    }

    const verifiedUploads: VerifiedUpload[] = [];
    for (const upload of completeRequest.uploads) {
      const payload = await verifyJWT(upload.token);
      const verifiedUpload = payload ? readUploadToken(payload, userId) : null;

      if (!verifiedUpload) {
        return NextResponse.json(
          { error: "유효하지 않은 업로드 정보입니다." },
          { status: 400 }
        );
      }

      verifiedUploads.push(verifiedUpload);
    }

    const uploadTypes = new Set(
      verifiedUploads.map((upload) => upload.uploadType)
    );
    if (uploadTypes.size !== 1) {
      return NextResponse.json(
        { error: "서로 다른 업로드 유형은 함께 완료할 수 없습니다." },
        { status: 400 }
      );
    }

    const uploadType = verifiedUploads[0].uploadType;
    const validation = validateFiles(
      verifiedUploads,
      getUploadValidationOptions(uploadType)
    );
    if (!validation.isValid) {
      // presign 단계에서 이미 올라간 객체가 공개 R2에 남지 않게 지운다.
      await Promise.all(
        verifiedUploads.map((upload) =>
          deleteFileFromR2(upload.fileKey).catch(() => null)
        )
      );
      return NextResponse.json(
        { error: validation.error },
        { status: 400 }
      );
    }

    for (const upload of verifiedUploads) {
      uploadedFileKeys.push(upload.fileKey);
      await verifyR2Object(upload);
    }

    const { data, error } = await supabase
      .from("files")
      .insert(
        verifiedUploads.map((upload) => ({
          file_key: upload.fileKey,
          original_name: upload.name,
          file_size: upload.size,
          mime_type: upload.type,
          created_by: userId,
        }))
      )
      .select();

    if (error) {
      await Promise.all(uploadedFileKeys.map((key) => deleteFileFromR2(key)));
      console.error("업로드 파일 메타데이터 저장 실패:", error);
      return NextResponse.json(
        { error: "파일 정보를 저장하는데 실패했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      files:
        data?.map((file) => ({
          ...file,
          url: getFileViewUrl(file.id),
        })) || [],
    });
  } catch (error) {
    await Promise.all(
      uploadedFileKeys.map((key) => deleteFileFromR2(key).catch(() => null))
    );
    if (error instanceof UploadVerificationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("업로드 완료 API 에러:", error);
    return NextResponse.json(
      { error: "파일 업로드 완료 처리에 실패했습니다." },
      { status: 500 }
    );
  }
}

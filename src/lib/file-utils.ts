import { v4 as uuidv4 } from "uuid";
import { deleteFileFromR2, uploadFileToR2 } from "./r2";
import { supabase } from "./supabase";

export type UploadType = "character-images" | "reference-files";
const BYTES_PER_MB = 1000 * 1000;

export interface UploadValidationOptions {
  maxSize?: number;
  allowedTypes?: string[];
  maxCount?: number;
}

export interface UploadFileMetadata {
  name: string;
  size: number;
  type: string;
}

// 손님 업로드에서 받는 형식과 저장 확장자. HTML·SVG·XML·스크립트처럼 브라우저가
// 문서로 실행할 수 있는 형식은 넣지 않는다.
export const UPLOAD_MIME_EXTENSIONS: Record<string, readonly string[]> = {
  "image/jpeg": ["jpg", "jpeg", "jfif"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "image/gif": ["gif"],
  "application/pdf": ["pdf"],
};

const SAFE_INLINE_MIME_TYPES = new Set(Object.keys(UPLOAD_MIME_EXTENSIONS));

export function normalizeMimeType(value: string | null | undefined): string {
  return (value ?? "").split(";")[0].trim().toLowerCase();
}

/** 브라우저에 inline으로 보여 줘도 되는 형식(래스터 이미지·PDF)인지 */
export function isSafeInlineMimeType(value: string | null | undefined): boolean {
  return SAFE_INLINE_MIME_TYPES.has(normalizeMimeType(value));
}

/**
 * 손님 주문 파일을 여는 주소. 공개 R2 주소 대신 인증·권한을 확인하는
 * /api/files/{id}/view를 거친다(짧은 서명 URL로 이동).
 */
export function getFileViewUrl(fileId: string): string {
  return `/api/files/${encodeURIComponent(fileId)}/view`;
}

/** 저장 키에 쓸 확장자. 사용자 파일명 대신 MIME에서 만든다. */
export function getUploadExtension(mimeType: string): string {
  return UPLOAD_MIME_EXTENSIONS[normalizeMimeType(mimeType)]?.[0] ?? "bin";
}

/** R2 키를 만들 때 넘길 안전한 파일명(확장자만 의미 있음) */
export function getUploadStorageName(mimeType: string): string {
  return `file.${getUploadExtension(mimeType)}`;
}

function getFileNameExtension(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

/**
 * 파일 앞부분(매직 바이트)이 선언한 MIME과 맞는지 확인한다.
 * 모르는 MIME이면 false.
 */
export function matchesMagicBytes(
  bytes: Uint8Array,
  mimeType: string
): boolean {
  const startsWith = (sig: number[], offset = 0) =>
    bytes.length >= offset + sig.length &&
    sig.every((value, index) => bytes[offset + index] === value);

  switch (normalizeMimeType(mimeType)) {
    case "image/jpeg":
      return startsWith([0xff, 0xd8, 0xff]);
    case "image/png":
      return startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "image/gif":
      return startsWith([0x47, 0x49, 0x46, 0x38]);
    case "image/webp":
      return (
        startsWith([0x52, 0x49, 0x46, 0x46]) &&
        startsWith([0x57, 0x45, 0x42, 0x50], 8)
      );
    case "application/pdf":
      return startsWith([0x25, 0x50, 0x44, 0x46, 0x2d]);
    default:
      return false;
  }
}

// type을 빼거나 모르는 값을 보내도 형식 제한이 꺼지지 않도록 기본값에도
// 허용 목록을 둔다(가장 좁은 캐릭터 이미지 기준).
export const DEFAULT_UPLOAD_VALIDATION_OPTIONS: UploadValidationOptions = {
  maxSize: 10 * BYTES_PER_MB,
  allowedTypes: ["image/jpeg", "image/png", "image/webp"],
  maxCount: 5,
};

export const UPLOAD_VALIDATION_OPTIONS: Record<
  UploadType,
  UploadValidationOptions
> = {
  "character-images": {
    maxSize: 10 * BYTES_PER_MB,
    allowedTypes: ["image/jpeg", "image/png", "image/webp"],
    maxCount: 5,
  },
  "reference-files": {
    maxSize: 100 * BYTES_PER_MB,
    allowedTypes: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "application/pdf",
    ],
    maxCount: 10,
  },
};

export function isUploadType(
  uploadType: string | null
): uploadType is UploadType {
  return uploadType === "character-images" || uploadType === "reference-files";
}

export function getUploadValidationOptions(
  uploadType: string | null | undefined
): UploadValidationOptions {
  return uploadType && isUploadType(uploadType)
    ? UPLOAD_VALIDATION_OPTIONS[uploadType]
    : DEFAULT_UPLOAD_VALIDATION_OPTIONS;
}

export interface FileMetadata {
  id: string;
  file_key: string;
  original_name: string;
  file_size: number;
  mime_type: string;
  url: string;
  created_at: string | null;
}

/**
 * 파일을 업로드하고 메타데이터를 데이터베이스에 저장합니다.
 */
export async function uploadFile(
  file: File,
  userId: number,
  folder = "uploads/custom-orders",
  orderId?: string,
  fileCategory?: "character_image" | "reference"
): Promise<FileMetadata> {
  try {
    // 파일을 Buffer로 변환
    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = normalizeMimeType(file.type);

    // 선언한 형식과 실제 내용이 다르면(예: image/png로 올린 HTML) 받지 않는다.
    if (!matchesMagicBytes(buffer, mimeType)) {
      throw new Error("파일 내용이 형식과 일치하지 않습니다.");
    }

    // R2에 업로드(키 확장자는 사용자 파일명이 아니라 MIME에서 만든다)
    const { fileKey } = await uploadFileToR2(
      buffer,
      getUploadStorageName(mimeType),
      mimeType,
      folder
    );

    // 데이터베이스에 메타데이터 저장
    const fileId = uuidv4();
    const insertData: {
      id: string;
      file_key: string;
      original_name: string;
      file_size: number;
      mime_type: string;
      created_by: number;
      order_id?: string;
      file_category?: "character_image" | "reference";
    } = {
      id: fileId,
      file_key: fileKey,
      original_name: file.name,
      file_size: file.size,
      mime_type: mimeType,
      created_by: userId,
    };

    // order_id와 file_category가 제공된 경우 추가
    if (orderId) {
      insertData.order_id = orderId;
    }
    if (fileCategory) {
      insertData.file_category = fileCategory;
    }

    const { data, error } = await supabase
      .from("files")
      .insert(insertData)
      .select()
      .single();

    if (error) {
      // R2에서 업로드된 파일 삭제 (롤백)
      await deleteFileFromR2(fileKey);
      throw error;
    }

    return {
      ...data,
      url: getFileViewUrl(data.id),
    };
  } catch (error) {
    console.error("파일 업로드 실패:", error);
    throw new Error("파일 업로드에 실패했습니다.");
  }
}

/**
 * 여러 파일을 병렬로 업로드합니다.
 */
export async function uploadMultipleFiles(
  files: File[],
  userId: number,
  folder = "uploads/custom-orders",
  orderId?: string,
  fileCategory?: "character_image" | "reference"
): Promise<FileMetadata[]> {
  const uploadPromises = files.map((file) =>
    uploadFile(file, userId, folder, orderId, fileCategory)
  );
  return await Promise.all(uploadPromises);
}

/**
 * 파일을 완전히 삭제합니다 (R2와 데이터베이스 row 모두).
 */
export async function deleteFile(fileId: string): Promise<void> {
  try {
    // 파일 정보 조회
    const { data: file, error: fetchError } = await supabase
      .from("files")
      .select("file_key")
      .eq("id", fileId)
      .single();

    if (fetchError || !file) {
      throw new Error("파일을 찾을 수 없습니다.");
    }

    // R2에서 실제 파일 삭제
    await deleteFileFromR2(file.file_key);

    // 데이터베이스에서 row 완전 삭제
    const { error: deleteError } = await supabase
      .from("files")
      .delete()
      .eq("id", fileId);

    if (deleteError) {
      throw deleteError;
    }
  } catch (error) {
    console.error("파일 삭제 실패:", error);
    throw new Error("파일 삭제에 실패했습니다.");
  }
}

/**
 * 여러 파일을 삭제합니다.
 */
export async function deleteMultipleFiles(fileIds: string[]): Promise<void> {
  const deletePromises = fileIds.map((id) => deleteFile(id));
  await Promise.all(deletePromises);
}

/**
 * 파일 ID 목록으로 파일 정보를 조회합니다.
 */
export async function getFilesByIds(
  fileIds: string[]
): Promise<FileMetadata[]> {
  if (!fileIds.length) return [];

  const { data, error } = await supabase
    .from("files")
    .select("*")
    .in("id", fileIds)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("파일 조회 실패:", error);
    throw new Error("파일 정보를 불러오는데 실패했습니다.");
  }

  return (
    data?.map((file) => ({
      ...file,
      url: getFileViewUrl(file.id),
    })) || []
  );
}

/**
 * 파일 타입과 크기를 검증합니다.
 */
export function validateFile(
  file: UploadFileMetadata,
  options: UploadValidationOptions = {}
): { isValid: boolean; error?: string } {
  const { maxSize = 10 * BYTES_PER_MB, allowedTypes } = options; // 기본 10MB

  // 파일 크기 검증
  if (file.size > maxSize) {
    return {
      isValid: false,
      error: `파일 크기는 ${Math.round(
        maxSize / BYTES_PER_MB
      )}MB 이하여야 합니다.`,
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      isValid: false,
      error: "빈 파일은 업로드할 수 없습니다.",
    };
  }

  // 파일 타입 검증: 허용 목록이 없으면 업로드 허용 형식 전체를 기준으로 한다.
  // MIME과 파일명 확장자를 둘 다 본다.
  const mimeType = normalizeMimeType(file.type);
  const allowed = allowedTypes ?? Object.keys(UPLOAD_MIME_EXTENSIONS);
  const allowedExtensions = UPLOAD_MIME_EXTENSIONS[mimeType];
  if (
    !allowed.includes(mimeType) ||
    !allowedExtensions ||
    // 확장자가 없는 이름(붙여넣은 이미지 등)은 MIME만 본다. 저장 키 확장자는
    // 어차피 MIME에서 만든다.
    (getFileNameExtension(file.name) !== "" &&
      !allowedExtensions.includes(getFileNameExtension(file.name)))
  ) {
    return {
      isValid: false,
      error: "지원되지 않는 파일 형식입니다.",
    };
  }

  return { isValid: true };
}

/**
 * 여러 파일을 검증합니다.
 */
export function validateFiles(
  files: UploadFileMetadata[],
  options: UploadValidationOptions = {}
): { isValid: boolean; error?: string } {
  const { maxCount = 10 } = options;

  // 파일 개수 검증
  if (files.length > maxCount) {
    return {
      isValid: false,
      error: `파일은 최대 ${maxCount}개까지 업로드 가능합니다.`,
    };
  }

  // 각 파일 개별 검증
  for (const file of files) {
    const validation = validateFile(file, options);
    if (!validation.isValid) {
      return validation;
    }
  }

  return { isValid: true };
}

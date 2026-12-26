import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash, randomUUID } from "crypto";

let cachedR2Client: S3Client | null = null;

const getRequiredEnv = (key: string): string => {
  const value = process.env[key];
  if (!value || value.trim().length === 0) {
    throw new Error(`${key} env is required.`);
  }
  return value.trim();
};

const getR2Client = (): S3Client => {
  if (cachedR2Client) return cachedR2Client;

  cachedR2Client = new S3Client({
    region: "auto",
    endpoint: getRequiredEnv("CLOUDFLARE_R2_ENDPOINT"),
    credentials: {
      accessKeyId: getRequiredEnv("CLOUDFLARE_R2_ACCESS_KEY_ID"),
      secretAccessKey: getRequiredEnv("CLOUDFLARE_R2_SECRET_ACCESS_KEY"),
    },
  });

  return cachedR2Client;
};

const getR2BucketName = (): string =>
  getRequiredEnv("CLOUDFLARE_R2_BUCKET_NAME");

export interface UploadFileResult {
  fileKey: string;
  url: string;
}

export interface R2FileObject {
  key: string;
  lastModified?: Date;
  size: number;
}

function createFileKey(fileName: string, folder: string): string {
  const timestamp = Date.now();
  // 공개 도메인에서 키를 추측할 수 없도록 암호학적 난수(UUIDv4)를 쓴다.
  const randomId = randomUUID();
  const rawExtension = fileName.includes(".")
    ? fileName.split(".").pop() || ""
    : "";
  // 확장자에 '/', '..' 같은 문자가 들어가지 않게 영문·숫자만 남긴다.
  const fileExtension =
    rawExtension.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  return `${folder}/${timestamp}-${randomId}.${fileExtension}`;
}

/**
 * 파일을 Cloudflare R2에 업로드합니다.
 */
export async function uploadFileToR2(
  file: Buffer,
  fileName: string,
  mimeType: string,
  folder = "uploads/custom-orders",
): Promise<UploadFileResult> {
  const fileKey = createFileKey(fileName, folder);

  try {
    const upload = new Upload({
      client: getR2Client(),
      params: {
        Bucket: getR2BucketName(),
        Key: fileKey,
        Body: file,
        ContentType: mimeType,
      },
    });

    await upload.done();

    const url = `${process.env.CLOUDFLARE_R2_PUBLIC_URL}/${fileKey}`;

    return {
      fileKey,
      url,
    };
  } catch (error) {
    console.error("R2 업로드 실패:", error);
    throw new Error("파일 업로드에 실패했습니다.");
  }
}

/**
 * 지정한 키로 파일을 Cloudflare R2에 업로드합니다.
 */
export async function uploadFileToR2Key(
  file: Buffer,
  fileKey: string,
  mimeType: string,
): Promise<UploadFileResult> {
  try {
    const command = new PutObjectCommand({
      Bucket: getR2BucketName(),
      Key: fileKey,
      Body: file,
      ContentType: mimeType,
    });

    await getR2Client().send(command);

    return {
      fileKey,
      url: getFileUrl(fileKey),
    };
  } catch (error) {
    console.error("R2 지정 키 업로드 실패:", error);
    throw new Error("파일 업로드에 실패했습니다.");
  }
}

/**
 * R2 안의 객체를 다른 키로 서버 측 복사합니다.
 *
 * 템플릿 복제처럼 같은 버킷 안에서 파일을 독립된 경로로 옮길 때 사용합니다.
 * 브라우저로 파일을 다시 내려받았다가 업로드하지 않으므로 큰 에셋도 서버
 * 메모리를 불필요하게 점유하지 않습니다.
 */
export async function copyFileInR2(
  sourceKey: string,
  destinationKey: string,
): Promise<UploadFileResult> {
  try {
    const bucketName = getR2BucketName();
    const command = new CopyObjectCommand({
      Bucket: bucketName,
      CopySource: `${bucketName}/${sourceKey}`,
      Key: destinationKey,
    });

    await getR2Client().send(command);

    return {
      fileKey: destinationKey,
      url: getFileUrl(destinationKey),
    };
  } catch (error) {
    console.error("R2 객체 복사 실패:", error);
    throw new Error("파일 복사에 실패했습니다.");
  }
}

/**
 * 브라우저가 R2로 직접 업로드할 수 있는 presigned PUT URL을 생성합니다.
 */
export interface PresignedUploadConstraints {
  /**
   * 지정하면 Content-Length를 서명에 넣어, 신고한 크기와 다른 PUT은 R2가
   * 서명 불일치로 거부한다.
   */
  contentLength?: number;
  /**
   * true면 Content-Type을 서명에 넣는다(기본 presigner는 Content-Type을
   * 서명하지 않아 PUT 때 아무 형식이나 보낼 수 있다).
   */
  enforceContentType?: boolean;
}

export async function createPresignedUploadUrl(
  fileName: string,
  mimeType: string,
  folder = "uploads/custom-orders",
  expiresIn = 5 * 60,
  constraints: PresignedUploadConstraints = {},
): Promise<UploadFileResult & { uploadUrl: string }> {
  const fileKey = createFileKey(fileName, folder);

  return createPresignedUploadUrlForKey(
    fileKey,
    mimeType,
    expiresIn,
    constraints,
  );
}

/**
 * 지정한 키에 브라우저가 직접 업로드할 수 있는 presigned PUT URL을
 * 생성합니다. 콘텐츠 해시 기반의 canonical asset처럼 키를 호출자가 정해야
 * 하는 경우에 사용합니다.
 */
export async function createPresignedUploadUrlForKey(
  fileKey: string,
  mimeType: string,
  expiresIn = 5 * 60,
  constraints: PresignedUploadConstraints = {},
): Promise<UploadFileResult & { uploadUrl: string }> {
  try {
    const command = new PutObjectCommand({
      Bucket: getR2BucketName(),
      Key: fileKey,
      ContentType: mimeType,
      ...(constraints.contentLength !== undefined
        ? { ContentLength: constraints.contentLength }
        : {}),
    });

    const uploadUrl = await getSignedUrl(getR2Client(), command, {
      expiresIn,
      ...(constraints.enforceContentType
        ? { signableHeaders: new Set(["content-type"]) }
        : {}),
    });

    return {
      fileKey,
      uploadUrl,
      url: getFileUrl(fileKey),
    };
  } catch (error) {
    console.error("R2 presigned URL 생성 실패:", error);
    throw new Error("파일 업로드 URL 생성에 실패했습니다.");
  }
}

/**
 * 비공개로 내려받을 수 있는 짧은 presigned GET URL을 만듭니다.
 *
 * 응답 Content-Type·Content-Disposition을 서명에 넣어 R2가 그대로 내보내게
 * 하므로, 저장된 Content-Type과 관계없이 안전한 형식으로만 열립니다.
 * URL 출처는 R2 S3 엔드포인트(*.r2.cloudflarestorage.com)라 temis.kr과
 * same-site가 아닙니다.
 */
export async function createPresignedDownloadUrl(
  fileKey: string,
  options: {
    expiresIn?: number;
    responseContentType?: string;
    responseContentDisposition?: string;
  } = {},
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: getR2BucketName(),
    Key: fileKey,
    ...(options.responseContentType
      ? { ResponseContentType: options.responseContentType }
      : {}),
    ...(options.responseContentDisposition
      ? { ResponseContentDisposition: options.responseContentDisposition }
      : {}),
  });

  return getSignedUrl(getR2Client(), command, {
    expiresIn: options.expiresIn ?? 5 * 60,
  });
}

/**
 * R2 객체의 실제 바이트를 읽어 SHA-256을 계산합니다.
 *
 * Presigned PUT 뒤 metadata만 받는 경로에서도 클라이언트가 보낸 hash를
 * authoritative 값으로 신뢰하지 않도록 서버에서 한 번 더 검증할 때 씁니다.
 */
export async function getFileContentHashFromR2(
  fileKey: string,
): Promise<string> {
  try {
    const response = await getR2Client().send(
      new GetObjectCommand({
        Bucket: getR2BucketName(),
        Key: fileKey,
      }),
    );

    if (!response.Body) {
      throw new Error("R2 object body is empty.");
    }

    const hash = createHash("sha256");
    if (response.Body instanceof ReadableStream) {
      const reader = response.Body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) hash.update(value);
      }
    } else {
      for await (const chunk of response.Body as AsyncIterable<
        Uint8Array | string
      >) {
        hash.update(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
      }
    }

    return hash.digest("hex");
  } catch (error) {
    console.error("R2 객체 hash 조회 실패:", error);
    throw new Error("업로드된 파일 내용을 확인할 수 없습니다.");
  }
}

/**
 * R2 객체의 앞부분 몇 바이트만 읽습니다(매직 바이트 확인용).
 */
export async function readFileHeadFromR2(
  fileKey: string,
  byteCount = 16,
): Promise<Uint8Array> {
  const response = await getR2Client().send(
    new GetObjectCommand({
      Bucket: getR2BucketName(),
      Key: fileKey,
      Range: `bytes=0-${Math.max(byteCount, 1) - 1}`,
    }),
  );
  if (!response.Body) return new Uint8Array();
  const bytes = await response.Body.transformToByteArray();
  return bytes.slice(0, byteCount);
}

/**
 * R2에 업로드된 객체의 메타데이터를 조회합니다.
 */
export async function getFileMetadataFromR2(fileKey: string): Promise<{
  contentLength: number;
  contentType: string;
}> {
  try {
    const command = new HeadObjectCommand({
      Bucket: getR2BucketName(),
      Key: fileKey,
    });

    const response = await getR2Client().send(command);

    return {
      contentLength: Number(response.ContentLength || 0),
      contentType: response.ContentType || "",
    };
  } catch (error) {
    console.error("R2 메타데이터 조회 실패:", error);
    throw new Error("업로드된 파일을 확인할 수 없습니다.");
  }
}

/**
 * Cloudflare R2에서 파일을 삭제합니다.
 */
export async function deleteFileFromR2(fileKey: string): Promise<void> {
  try {
    const command = new DeleteObjectCommand({
      Bucket: getR2BucketName(),
      Key: fileKey,
    });

    await getR2Client().send(command);
  } catch (error) {
    console.error("R2 삭제 실패:", error);
    throw new Error("파일 삭제에 실패했습니다.");
  }
}

/**
 * Cloudflare R2에서 prefix로 객체 키를 조회합니다.
 */
export async function listFileKeysFromR2Prefix(
  prefix: string,
): Promise<string[]> {
  const objects = await listFileObjectsFromR2Prefix(prefix);
  return objects.map((object) => object.key);
}

/**
 * Cloudflare R2에서 prefix로 객체 키와 메타데이터를 조회합니다.
 */
export async function listFileObjectsFromR2Prefix(
  prefix: string,
): Promise<R2FileObject[]> {
  const objects: R2FileObject[] = [];
  let continuationToken: string | undefined;

  try {
    do {
      const command = new ListObjectsV2Command({
        Bucket: getR2BucketName(),
        Prefix: prefix,
        ContinuationToken: continuationToken,
      });
      const response = await getR2Client().send(command);

      response.Contents?.forEach((object) => {
        if (object.Key) {
          objects.push({
            key: object.Key,
            lastModified: object.LastModified,
            size: Number(object.Size ?? 0),
          });
        }
      });

      continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    return objects;
  } catch (error) {
    console.error("R2 prefix 조회 실패:", error);
    throw new Error("파일 목록 조회에 실패했습니다.");
  }
}

/**
 * Cloudflare R2에서 여러 객체를 삭제합니다.
 */
export async function deleteFilesFromR2(fileKeys: string[]): Promise<number> {
  const uniqueKeys = Array.from(new Set(fileKeys.filter(Boolean)));
  let deletedCount = 0;

  try {
    for (let index = 0; index < uniqueKeys.length; index += 1000) {
      const chunk = uniqueKeys.slice(index, index + 1000);
      if (chunk.length === 0) continue;

      const command = new DeleteObjectsCommand({
        Bucket: getR2BucketName(),
        Delete: {
          Objects: chunk.map((key) => ({ Key: key })),
          Quiet: true,
        },
      });

      await getR2Client().send(command);
      deletedCount += chunk.length;
    }

    return deletedCount;
  } catch (error) {
    console.error("R2 일괄 삭제 실패:", error);
    throw new Error("파일 삭제에 실패했습니다.");
  }
}

/**
 * Cloudflare R2에서 prefix 아래의 모든 객체를 삭제합니다.
 */
export async function deleteFilesFromR2Prefix(prefix: string): Promise<number> {
  const fileKeys = await listFileKeysFromR2Prefix(prefix);
  return deleteFilesFromR2(fileKeys);
}

/**
 * 파일 키에서 공개 URL을 생성합니다.
 */
export function getFileUrl(fileKey: string): string {
  const publicUrl =
    process.env.NEXT_PUBLIC_CLOUDFLARE_R2_PUBLIC_URL ||
    process.env.CLOUDFLARE_R2_PUBLIC_URL;
  if (!publicUrl) throw new Error("R2 public URL configuration is required.");
  return `${publicUrl.replace(/\/+$/, "")}/${fileKey}`;
}

/**
 * Cloudflare R2에서 파일을 다운로드합니다.
 */
export async function downloadFileFromR2(
  fileKey: string,
  maxBytes?: number,
): Promise<{
  buffer: Buffer;
  contentType: string;
  contentLength: number;
}> {
  try {
    const command = new GetObjectCommand({
      Bucket: getR2BucketName(),
      Key: fileKey,
    });

    const response = await getR2Client().send(command);

    if (!response.Body) {
      throw new Error("파일을 찾을 수 없습니다.");
    }

    if (maxBytes && Number(response.ContentLength) > maxBytes) {
      if (
        "destroy" in response.Body &&
        typeof response.Body.destroy === "function"
      )
        response.Body.destroy();
      throw new Error("파일 크기 제한을 초과했습니다.");
    }

    // Stream을 Buffer로 변환
    const chunks: Uint8Array[] = [];
    let byteSize = 0;
    const appendChunk = (chunk: Uint8Array) => {
      byteSize += chunk.byteLength;
      if (maxBytes && byteSize > maxBytes)
        throw new Error("파일 크기 제한을 초과했습니다.");
      chunks.push(chunk);
    };

    if (response.Body instanceof ReadableStream) {
      const reader = response.Body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          try {
            appendChunk(value);
          } catch (error) {
            await reader.cancel();
            throw error;
          }
        }
      }
    } else {
      // Node.js 환경에서의 처리
      const stream = response.Body as NodeJS.ReadableStream;
      for await (const chunk of stream) {
        // chunk가 string이면 Buffer로 변환하고, 그 다음 Uint8Array로 변환
        if (typeof chunk === "string") {
          appendChunk(new Uint8Array(Buffer.from(chunk)));
        } else if (chunk instanceof Buffer) {
          appendChunk(new Uint8Array(chunk));
        } else {
          appendChunk(chunk);
        }
      }
    }

    const buffer = Buffer.concat(chunks);

    return {
      buffer,
      contentType: response.ContentType || "application/octet-stream",
      contentLength: response.ContentLength || buffer.length,
    };
  } catch (error) {
    console.error("R2 다운로드 실패:", error);
    throw new Error("파일 다운로드에 실패했습니다.");
  }
}

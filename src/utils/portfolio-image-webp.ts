/**
 * 포트폴리오 이미지를 업로드 전에 브라우저에서 WebP로 바꾼다.
 * R2에는 브라우저가 바로 올리므로(presign) 변환도 브라우저에서 한다.
 *
 * - maxWidth가 있으면 그 너비보다 큰 이미지만 비율을 지켜 줄인다(목록 카드용 썸네일).
 * - GIF(움직이는 이미지일 수 있음)는 그대로 둔다.
 * - 브라우저가 WebP 인코딩을 못 하거나 변환 결과가 더 크면 원본을 그대로 쓴다.
 */
export interface PortfolioWebpOptions {
  maxWidth?: number;
  quality?: number;
}

export const PORTFOLIO_THUMBNAIL_MAX_WIDTH = 960;
export const PORTFOLIO_THUMBNAIL_WEBP_QUALITY = 0.82;
export const PORTFOLIO_IMAGE_WEBP_QUALITY = 0.88;

const SKIPPED_TYPES = new Set(["image/gif"]);

const loadImage = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Failed to load the selected image."));
    };
    image.src = objectUrl;
  });

const toWebpFileName = (name: string): string => {
  const dotIndex = name.lastIndexOf(".");
  const base = dotIndex > 0 ? name.slice(0, dotIndex) : name || "image";
  return `${base}.webp`;
};

export async function convertPortfolioImageToWebp(
  file: File,
  {
    maxWidth,
    quality = PORTFOLIO_IMAGE_WEBP_QUALITY,
  }: PortfolioWebpOptions = {},
): Promise<File> {
  if (SKIPPED_TYPES.has(file.type)) {
    return file;
  }

  try {
    const image = await loadImage(file);
    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (!sourceWidth || !sourceHeight) {
      return file;
    }

    const needsResize = Boolean(maxWidth && sourceWidth > maxWidth);
    if (file.type === "image/webp" && !needsResize) {
      return file;
    }

    const scale = needsResize && maxWidth ? maxWidth / sourceWidth : 1;
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      return file;
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality),
    );

    // WebP를 지원하지 않는 브라우저는 PNG를 돌려준다 → 원본 유지.
    if (!blob || blob.type !== "image/webp") {
      return file;
    }
    if (!needsResize && blob.size >= file.size) {
      return file;
    }

    return new File([blob], toWebpFileName(file.name), {
      type: "image/webp",
      lastModified: file.lastModified,
    });
  } catch (error) {
    console.warn(
      "Portfolio WebP conversion failed, uploading original:",
      error,
    );
    return file;
  }
}

export const convertPortfolioThumbnailToWebp = (file: File): Promise<File> =>
  convertPortfolioImageToWebp(file, {
    maxWidth: PORTFOLIO_THUMBNAIL_MAX_WIDTH,
    quality: PORTFOLIO_THUMBNAIL_WEBP_QUALITY,
  });

export const convertPortfolioImagesToWebp = (files: File[]): Promise<File[]> =>
  Promise.all(files.map((file) => convertPortfolioImageToWebp(file)));

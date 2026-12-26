import { isUuid } from "@/lib/postgrest-filter";
import { supabaseAdminServer as supabase } from "@/lib/supabase-admin-server";

/**
 * 맞춤 시간표 주문에 업로드 파일을 연결한다.
 * 요청자 본인이 올린 파일(created_by)이고, 아직 주문에 안 붙었거나 이 주문에 붙은 파일만 연결한다.
 * 남의 파일 ID나 다른 주문의 파일이 섞이면 아무 것도 바꾸지 않고 에러를 던진다.
 */
export async function linkOwnedFilesToTimetableOrder({
  fileIds,
  orderId,
  userId,
  fileCategory,
}: {
  fileIds: unknown;
  orderId: string;
  userId: number;
  fileCategory: "character_image" | "reference";
}): Promise<void> {
  if (!Array.isArray(fileIds) || fileIds.length === 0) {
    return;
  }

  if (fileIds.length > 50 || !fileIds.every((fileId) => isUuid(fileId))) {
    throw new Error("유효하지 않은 파일 ID가 포함되어 있습니다.");
  }

  if (!isUuid(orderId)) {
    throw new Error("유효하지 않은 주문 ID입니다.");
  }

  const uniqueFileIds = Array.from(new Set(fileIds as string[]));

  // 먼저 소유권 확인 (일부만 연결되는 일이 없도록 업데이트 전에 검사)
  const { data: ownedFiles, error: ownedFilesError } = await supabase
    .from("files")
    .select("id")
    .in("id", uniqueFileIds)
    .eq("created_by", userId)
    .or(`order_id.is.null,order_id.eq.${orderId}`);

  if (ownedFilesError) {
    throw ownedFilesError;
  }

  if ((ownedFiles ?? []).length !== uniqueFileIds.length) {
    throw new Error("본인이 업로드한 파일만 주문에 연결할 수 있습니다.");
  }

  const { error: updateError } = await supabase
    .from("files")
    .update({
      order_id: orderId,
      file_category: fileCategory,
    })
    .in("id", uniqueFileIds)
    .eq("created_by", userId);

  if (updateError) {
    throw updateError;
  }
}

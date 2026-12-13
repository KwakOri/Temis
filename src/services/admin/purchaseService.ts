import { TemplatePurchaseRequestWithRelations } from "@/types/admin";

export type PurchaseRequestListStatus = "pending" | "processed";

export class AdminPurchaseService {
  private static baseUrl = "/api/admin/purchase-requests";

  static async getPurchaseRequestPage(params: {
    status: PurchaseRequestListStatus;
    limit: number;
    offset: number;
  }): Promise<{
    requests: TemplatePurchaseRequestWithRelations[];
    total: number;
  }> {
    const search = new URLSearchParams({
      status: params.status,
      limit: String(params.limit),
      offset: String(params.offset),
    });
    const response = await fetch(`${this.baseUrl}?${search}`, {
      credentials: "include",
    });
    const result = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(result?.error || "구매 요청을 가져오는데 실패했습니다.");
    }

    return { requests: result?.requests ?? [], total: result?.total ?? 0 };
  }

  static async getPendingPurchaseCount(): Promise<number> {
    const response = await fetch(
      `${this.baseUrl}?status=pending&countOnly=1`,
      { credentials: "include" }
    );
    const result = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(result?.error || "결제 대기 건수를 가져오지 못했습니다.");
    }

    return result?.total ?? 0;
  }

  static async updatePurchaseRequestStatus(
    requestId: string,
    status: string
  ): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${requestId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      credentials: "include",
      body: JSON.stringify({ status }),
    });

    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(
        result?.error || "구매 요청 상태 업데이트에 실패했습니다."
      );
    }
  }

  // 통합 승인 프로세스: 접근 권한 부여, 구매 요청 완료 처리, 메일 발송을 서버가 처리한다.
  // plan은 요청에 이미 기록된 값만 쓰므로 클라이언트에서 별도로 지정하지 않는다.
  static async approvePurchaseRequest(requestId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/${requestId}/approve`, {
      method: "POST",
      credentials: "include",
    });

    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(result?.error || "권한 부여에 실패했습니다.");
    }
  }
}

import type {
  GrantTimetableOrderTemplateAccessResponse,
  RevokeTimetableOrderTemplateAccessResponse,
  TimetableOrderTemplateAccessResponse,
} from "@/types/customTimetableOrderAccess";
import {
  CustomOrder,
  GetCalendarResponse,
  GetCustomOrdersParams,
  GetCustomOrdersResponse,
  LegacyOrder,
  MigrationResult,
  MigrationStatus,
  UpdateCustomOrderData,
} from "@/types/admin";
import type {
  AdminUpdateThumbnailCustomOrderData,
  CompleteThumbnailCustomOrderResponse,
  RevokeThumbnailOrderTemplateGrantResponse,
  ThumbnailCustomOrder,
  ThumbnailCustomOrdersCalendarResponse,
  ThumbnailCustomOrdersResponse,
  ThumbnailOrderTemplateCandidatesResponse,
} from "@/types/customThumbnailOrder";

export class AdminOrderService {
  private static baseUrl = "/api/admin";

  // Custom Orders
  static async getCustomOrders(
    params: GetCustomOrdersParams = {},
  ): Promise<GetCustomOrdersResponse> {
    const searchParams = new URLSearchParams();

    if (params.status) searchParams.append("status", params.status);
    if (params.page) searchParams.append("page", params.page.toString());
    if (params.limit) searchParams.append("limit", params.limit.toString());
    if (params.sortBy) searchParams.append("sortBy", params.sortBy);
    if (params.sortOrder) searchParams.append("sortOrder", params.sortOrder);

    const response = await fetch(
      `${this.baseUrl}/custom-orders?${searchParams.toString()}`,
    );

    if (!response.ok) {
      throw new Error("주문 목록을 가져오는데 실패했습니다.");
    }

    return response.json();
  }

  static async updateCustomOrder(
    orderId: string,
    data: UpdateCustomOrderData,
  ): Promise<CustomOrder> {
    const response = await fetch(`${this.baseUrl}/custom-orders/${orderId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "주문 업데이트에 실패했습니다.");
    }

    return response.json();
  }

  static async getThumbnailCustomOrders(
    params: GetCustomOrdersParams = {},
  ): Promise<ThumbnailCustomOrdersResponse> {
    const searchParams = new URLSearchParams();
    if (params.status) searchParams.append("status", params.status);
    if (params.page) searchParams.append("page", params.page.toString());
    if (params.limit) searchParams.append("limit", params.limit.toString());
    if (params.sortBy) searchParams.append("sortBy", params.sortBy);
    if (params.sortOrder) searchParams.append("sortOrder", params.sortOrder);
    if (params.deadlineRequired) {
      searchParams.append("deadlineRequired", "true");
    }

    const response = await fetch(
      `${this.baseUrl}/custom-orders/thumbnail?${searchParams.toString()}`,
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(
        result.error || "썸네일 주문 목록을 가져오는데 실패했습니다.",
      );
    }
    return result;
  }

  static async getThumbnailCustomOrdersCalendar(
    startDate: string,
    endDate: string,
  ): Promise<ThumbnailCustomOrdersCalendarResponse> {
    const response = await fetch(
      `${this.baseUrl}/custom-orders/thumbnail/calendar?startDate=${startDate}&endDate=${endDate}`,
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(
        result.error || "썸네일 캘린더 데이터를 가져오는데 실패했습니다.",
      );
    }
    return result;
  }

  static async getThumbnailOrderTemplateCandidates(): Promise<ThumbnailOrderTemplateCandidatesResponse> {
    const response = await fetch(
      `${this.baseUrl}/custom-orders/thumbnail/templates`,
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(
        result.error || "완료 처리 가능한 썸네일 템플릿을 불러오지 못했습니다.",
      );
    }
    return result;
  }

  static async updateThumbnailCustomOrder(
    orderId: string,
    data: AdminUpdateThumbnailCustomOrderData,
  ): Promise<ThumbnailCustomOrder> {
    const response = await fetch(
      `${this.baseUrl}/custom-orders/thumbnail/${orderId}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "썸네일 주문 업데이트에 실패했습니다.");
    }
    return result.order;
  }

  static async completeThumbnailCustomOrder(
    orderId: string,
    resultTemplateId: string,
  ): Promise<CompleteThumbnailCustomOrderResponse> {
    const response = await fetch(
      `${this.baseUrl}/custom-orders/thumbnail/${orderId}/complete`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resultTemplateId }),
      },
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "썸네일 주문 완료 처리에 실패했습니다.");
    }
    return result;
  }

  static async revokeThumbnailOrderTemplateGrant(
    orderId: string,
    grantId: string,
  ): Promise<RevokeThumbnailOrderTemplateGrantResponse> {
    const response = await fetch(
      `${this.baseUrl}/custom-orders/thumbnail/${orderId}/grants/${grantId}/revoke`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      },
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "썸네일 권한 회수에 실패했습니다.");
    }
    return result;
  }

  static async getCustomOrderTemplateAccess(
    orderId: string,
  ): Promise<TimetableOrderTemplateAccessResponse> {
    const response = await fetch(
      `${this.baseUrl}/custom-orders/${orderId}/template-access`,
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(
        result.error || "시간표 템플릿 권한을 불러오지 못했습니다.",
      );
    }
    return result;
  }

  static async grantCustomOrderTemplateAccess(
    orderId: string,
    templateId: string,
  ): Promise<GrantTimetableOrderTemplateAccessResponse> {
    const response = await fetch(
      `${this.baseUrl}/custom-orders/${orderId}/template-access`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId }),
      },
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "시간표 템플릿 권한 부여에 실패했습니다.");
    }
    return result;
  }

  static async revokeCustomOrderTemplateAccess(
    orderId: string,
    templateId: string,
  ): Promise<RevokeTimetableOrderTemplateAccessResponse> {
    const response = await fetch(
      `${this.baseUrl}/custom-orders/${orderId}/template-access?templateId=${encodeURIComponent(templateId)}`,
      { method: "DELETE" },
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || "시간표 템플릿 권한 회수에 실패했습니다.");
    }
    return result;
  }

  // Calendar
  static async getCustomOrdersCalendar(
    startDate: string,
    endDate: string,
  ): Promise<GetCalendarResponse> {
    const response = await fetch(
      `${this.baseUrl}/custom-orders/calendar?startDate=${startDate}&endDate=${endDate}`,
    );

    if (!response.ok) {
      throw new Error("캘린더 데이터를 가져오는데 실패했습니다.");
    }

    const data = await response.json();

    return data;
  }

  static async getLegacyOrdersCalendar(
    startDate: string,
    endDate: string,
  ): Promise<{
    orders: LegacyOrder[];
    dateRange: { startDate: string; endDate: string };
  }> {
    const response = await fetch(
      `${this.baseUrl}/legacy-orders/calendar?startDate=${startDate}&endDate=${endDate}`,
    );

    if (!response.ok) {
      throw new Error("레거시 캘린더 데이터를 가져오는데 실패했습니다.");
    }

    const data = await response.json();

    return data;
  }

  // Legacy Orders
  static async updateLegacyOrder(
    orderId: string,
    data: UpdateCustomOrderData,
  ): Promise<LegacyOrder> {
    const response = await fetch(`${this.baseUrl}/legacy-orders/${orderId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "레거시 주문 업데이트에 실패했습니다.");
    }

    return response.json();
  }

  // Migration
  static async getMigrationStatus(): Promise<MigrationStatus> {
    const response = await fetch(`${this.baseUrl}/migrate-file-references`);

    if (!response.ok) {
      throw new Error("마이그레이션 상태를 가져오는데 실패했습니다.");
    }

    return response.json();
  }

  static async runMigration(): Promise<MigrationResult> {
    const response = await fetch(`${this.baseUrl}/migrate-file-references`, {
      method: "POST",
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "마이그레이션 실행에 실패했습니다.");
    }

    return response.json();
  }
}

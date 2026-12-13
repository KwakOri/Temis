import { queryKeys } from "@/lib/queryKeys";
import { AdminOrderService } from "@/services/admin/orderService";
import { GetCustomOrdersParams, UpdateCustomOrderData } from "@/types/admin";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const useAdminCustomOrders = (params: GetCustomOrdersParams = {}) => {
  return useQuery({
    queryKey: queryKeys.admin.customOrders(params),
    queryFn: () => AdminOrderService.getCustomOrders(params),
    staleTime: 2 * 60 * 1000, // 2 minutes
    gcTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useUpdateCustomOrder = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      orderId,
      data,
    }: {
      orderId: string;
      data: UpdateCustomOrderData;
    }) => AdminOrderService.updateCustomOrder(orderId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.customOrdersRoot(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.calendarRoot("custom"),
      });
    },
  });
};

export const useAdminThumbnailOrders = (params: GetCustomOrdersParams = {}) => {
  return useQuery({
    queryKey: queryKeys.admin.thumbnailOrders(params),
    queryFn: () => AdminOrderService.getThumbnailCustomOrders(params),
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};

export const useAdminThumbnailOrderTemplateCandidates = () => {
  return useQuery({
    queryKey: queryKeys.admin.thumbnailOrderTemplateCandidates(),
    queryFn: () => AdminOrderService.getThumbnailOrderTemplateCandidates(),
    staleTime: 2 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });
};

export const useUpdateAdminThumbnailOrder = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      orderId,
      data,
    }: {
      orderId: string;
      data: import("@/types/customThumbnailOrder").AdminUpdateThumbnailCustomOrderData;
    }) => AdminOrderService.updateThumbnailCustomOrder(orderId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.thumbnailOrdersRoot(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.customOrdersRoot(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.calendarRoot("thumbnail"),
      });
    },
  });
};

export const useCompleteThumbnailCustomOrder = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      orderId,
      resultTemplateId,
    }: {
      orderId: string;
      resultTemplateId: string;
    }) =>
      AdminOrderService.completeThumbnailCustomOrder(orderId, resultTemplateId),
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.thumbnailOrdersRoot(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.customOrdersRoot(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.calendarRoot("thumbnail"),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.thumbnailOrderTemplateCandidates(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.user.templates(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.shop.userAccess(String(result.access.user_id)),
      });
    },
  });
};

export const useAdminCustomOrderTemplateAccess = (orderId: string) => {
  return useQuery({
    queryKey: queryKeys.admin.customOrderTemplateAccess(orderId),
    queryFn: () => AdminOrderService.getCustomOrderTemplateAccess(orderId),
    staleTime: 30 * 1000,
  });
};

const useInvalidateCustomOrderTemplateAccess = () => {
  const queryClient = useQueryClient();
  return (orderId: string, userId: number) => {
    queryClient.invalidateQueries({
      queryKey: queryKeys.admin.customOrderTemplateAccess(orderId),
    });
    queryClient.invalidateQueries({ queryKey: queryKeys.user.templates() });
    queryClient.invalidateQueries({
      queryKey: queryKeys.shop.userAccess(String(userId)),
    });
  };
};

export const useGrantCustomOrderTemplateAccess = () => {
  const invalidate = useInvalidateCustomOrderTemplateAccess();
  return useMutation({
    mutationFn: ({
      orderId,
      templateId,
    }: {
      orderId: string;
      templateId: string;
    }) => AdminOrderService.grantCustomOrderTemplateAccess(orderId, templateId),
    onSuccess: (result, { orderId }) => {
      invalidate(orderId, result.access.user_id);
    },
  });
};

export const useRevokeCustomOrderTemplateAccess = () => {
  const invalidate = useInvalidateCustomOrderTemplateAccess();
  return useMutation({
    mutationFn: ({
      orderId,
      templateId,
    }: {
      orderId: string;
      templateId: string;
      userId: number;
    }) => AdminOrderService.revokeCustomOrderTemplateAccess(orderId, templateId),
    onSuccess: (_result, { orderId, userId }) => {
      invalidate(orderId, userId);
    },
  });
};

export const useRevokeThumbnailOrderTemplateGrant = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ orderId, grantId }: { orderId: string; grantId: string }) =>
      AdminOrderService.revokeThumbnailOrderTemplateGrant(orderId, grantId),
    onSuccess: (result) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.thumbnailOrdersRoot(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.customOrdersRoot(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.calendarRoot("thumbnail"),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.thumbnailOrderTemplateCandidates(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.user.templates(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.shop.userAccess(String(result.grant.user_id)),
      });
    },
  });
};

// Alias for component compatibility
export const useUpdateCustomOrderStatus = useUpdateCustomOrder;

export const useUpdateLegacyOrder = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      orderId,
      data,
    }: {
      orderId: string;
      data: UpdateCustomOrderData;
    }) => AdminOrderService.updateLegacyOrder(orderId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.calendarRoot("legacy"),
      });
    },
  });
};

// Calendar hooks with date formatting
export const useAdminCustomOrdersCalendar = (year: number, month: number) => {
  const startDate = new Date(year, month, 1);
  const endDate = new Date(year, month + 1, 0);

  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const startDateStr = formatDate(startDate);
  const endDateStr = formatDate(endDate);

  return useQuery({
    queryKey: queryKeys.admin.calendar("custom", startDateStr, endDateStr),
    queryFn: () =>
      AdminOrderService.getCustomOrdersCalendar(startDateStr, endDateStr),
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
};

export const useAdminLegacyOrdersCalendar = (year: number, month: number) => {
  const startDate = new Date(year, month, 1);
  const endDate = new Date(year, month + 1, 0);

  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const startDateStr = formatDate(startDate);
  const endDateStr = formatDate(endDate);

  return useQuery({
    queryKey: queryKeys.admin.calendar("legacy", startDateStr, endDateStr),
    queryFn: () =>
      AdminOrderService.getLegacyOrdersCalendar(startDateStr, endDateStr),
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
  });
};

export const useAdminThumbnailOrdersCalendar = (
  year: number,
  month: number,
) => {
  const startDate = new Date(year, month, 1);
  const endDate = new Date(year, month + 1, 0);

  const formatDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const startDateStr = formatDate(startDate);
  const endDateStr = formatDate(endDate);

  return useQuery({
    queryKey: queryKeys.admin.calendar("thumbnail", startDateStr, endDateStr),
    queryFn: () =>
      AdminOrderService.getThumbnailCustomOrdersCalendar(
        startDateStr,
        endDateStr,
      ),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

export const useAdminMigrationStatus = () => {
  return useQuery({
    queryKey: queryKeys.admin.migrationStatus(),
    queryFn: () => AdminOrderService.getMigrationStatus(),
    staleTime: 30 * 1000, // 30 seconds
    gcTime: 2 * 60 * 1000, // 2 minutes
  });
};

export const useMigrateCustomOrders = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: AdminOrderService.runMigration,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.migrationStatus(),
      });
    },
  });
};

export const useUpdateCustomOrderDeadline = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      orderId,
      deadline,
    }: {
      orderId: string;
      deadline: string;
    }) => AdminOrderService.updateCustomOrder(orderId, { deadline }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.customOrdersRoot(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.calendarRoot("custom"),
      });
    },
  });
};

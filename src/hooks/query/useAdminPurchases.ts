import { queryKeys } from "@/lib/queryKeys";
import {
  AdminPurchaseService,
  type PurchaseRequestListStatus,
} from "@/services/admin/purchaseService";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export const useAdminPurchaseRequestPage = (
  status: PurchaseRequestListStatus,
  limit: number,
  offset: number,
) => {
  return useQuery({
    queryKey: queryKeys.admin.purchaseRequestPage(status, limit, offset),
    queryFn: () =>
      AdminPurchaseService.getPurchaseRequestPage({ status, limit, offset }),
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });
};

// 사이드바 「판매 관리」 빨간 숫자. 새 신청을 놓치지 않게 1분마다 다시 센다.
export const usePendingPurchaseCount = (enabled = true) => {
  return useQuery({
    queryKey: queryKeys.admin.pendingPurchaseCount(),
    queryFn: () => AdminPurchaseService.getPendingPurchaseCount(),
    enabled,
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });
};

export const useApprovePurchaseRequest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: string) =>
      AdminPurchaseService.approvePurchaseRequest(requestId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.purchaseRequests(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.user.templates(),
      });
    },
  });
};

export const useRejectPurchaseRequest = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: string) =>
      AdminPurchaseService.updatePurchaseRequestStatus(requestId, "rejected"),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.purchaseRequests(),
      });
    },
  });
};

"use client";

import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { TemplateCover } from "@/components/templates/template-cover";
import TemplateDetailContent from "@/components/shop/TemplateDetailContent";
import { useAuth } from "@/contexts/AuthContext";
import {
  useDeleteCatalogCover,
  useUploadCatalogCover,
} from "@/hooks/query/useCatalogCover";
import {
  useAdminArtists,
  useUpdateTemplateArtists,
} from "@/hooks/query/useAdminArtists";
import {
  useRoyaltySettingsTemplate,
  useUpdateTemplateRoyaltyRule,
} from "@/hooks/query/useAdminRoyalties";
import {
  useAdminTemplate,
  useCreateShopTemplate,
  useCreateTemplatePlan,
  useDeleteTemplatePlan,
  useUpdateAdminTemplate,
  useUpdateShopTemplate,
  useUpdateTemplatePlan,
} from "@/hooks/query/useAdminTemplates";
import { AdminTemplateService } from "@/services/admin/templateService";
import type {
  Artist,
  ArtistRoyaltyRule,
  RoyaltyRuleInput,
  RoyaltyRuleType,
  TemplateProductRoyaltySettingsArtist,
  TemplateWithShopTemplateAndPlans,
} from "@/types/admin";
import type { ShopTemplateWithPlans as ShopTemplateDetailData } from "@/types/templateDetail";
import { resolveConsumerTemplateKind } from "@/utils/templates/consumer-template";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";

interface PlanOptions {
  is_artist: boolean;
  is_memo: boolean;
  is_multi_schedule: boolean;
  is_guerrilla: boolean;
  is_offline_memo: boolean;
}

interface ProductForm {
  templateName: string;
  templateDescription: string;
  title: string;
  detailed_description: string;
  litePrice: number | null;
  proPrice: number;
  /** 구매 승인 시 주는 이용 기간(일). null = 영구. 공개 템플릿만. */
  accessDays: number | null;
  sale: SaleForm;
  features: string[];
  requirements: string;
  purchase_instructions: string;
  templateOptions: PlanOptions;
}

/** 기간 세일 입력값. 시각은 한국 시간 datetime-local 문자열(YYYY-MM-DDTHH:mm). */
interface SaleForm {
  enabled: boolean;
  litePrice: number | null;
  proPrice: number | null;
  startsAt: string;
  endsAt: string;
  label: string;
}

const emptySaleForm: SaleForm = {
  enabled: false,
  litePrice: null,
  proPrice: null,
  startsAt: "",
  endsAt: "",
  label: "",
};

const toKstInputValue = (iso: string | null | undefined) => {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 16);
};

const fromKstInputValue = (value: string) => {
  if (!value) return null;
  const ms = Date.parse(`${value}:00+09:00`);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
};

const saleFormFromPlans = (
  litePlan: Partial<TemplatePlanSaleFields> | undefined,
  proPlan: Partial<TemplatePlanSaleFields> | undefined,
): SaleForm => {
  const source = proPlan?.sale_price != null ? proPlan : litePlan;
  if (!source || source.sale_price == null) {
    return emptySaleForm;
  }
  return {
    enabled: true,
    litePrice: litePlan?.sale_price ?? null,
    proPrice: proPlan?.sale_price ?? null,
    startsAt: toKstInputValue(source.sale_starts_at),
    endsAt: toKstInputValue(source.sale_ends_at),
    label: source.sale_label ?? "",
  };
};

interface TemplatePlanSaleFields {
  sale_price: number | null;
  sale_starts_at: string | null;
  sale_ends_at: string | null;
  sale_label: string | null;
}

/** 플랜 하나에 저장할 세일 값. 세일을 끄거나 그 플랜 세일가가 비면 전부 null. */
const buildPlanSaleFields = (
  sale: SaleForm,
  salePrice: number | null,
): TemplatePlanSaleFields => {
  const startsAt = fromKstInputValue(sale.startsAt);
  const endsAt = fromKstInputValue(sale.endsAt);
  if (!sale.enabled || salePrice === null || !startsAt || !endsAt) {
    return {
      sale_price: null,
      sale_starts_at: null,
      sale_ends_at: null,
      sale_label: null,
    };
  }
  return {
    sale_price: salePrice,
    sale_starts_at: startsAt,
    sale_ends_at: endsAt,
    sale_label: sale.label.trim() || null,
  };
};

/** 오늘 0시(한국 시간) */
const defaultSaleStart = () =>
  `${toKstInputValue(new Date().toISOString()).slice(0, 10)}T00:00`;

/** 7일 뒤 0시(한국 시간) = 시작일 포함 7일 */
const defaultSaleEnd = () =>
  `${toKstInputValue(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()).slice(0, 10)}T00:00`;

/** 세일 입력 검사. 문제 있으면 안내 문구, 없으면 null. */
const validateSaleForm = (
  sale: SaleForm,
  litePrice: number | null,
  proPrice: number,
): string | null => {
  if (!sale.enabled) return null;
  const startsAt = fromKstInputValue(sale.startsAt);
  const endsAt = fromKstInputValue(sale.endsAt);
  if (!startsAt || !endsAt) return "세일 시작·종료 시각을 모두 넣어 주세요.";
  if (Date.parse(endsAt) <= Date.parse(startsAt))
    return "세일 종료 시각은 시작 시각보다 뒤여야 합니다.";
  const liteSale = litePrice === null ? null : sale.litePrice;
  if (sale.proPrice === null && liteSale === null)
    return "세일가를 하나 이상 넣어 주세요.";
  if (sale.proPrice !== null && sale.proPrice >= proPrice)
    return "PRO 세일가는 정가보다 낮아야 합니다.";
  if (liteSale !== null && litePrice !== null && liteSale >= litePrice)
    return "LITE 세일가는 정가보다 낮아야 합니다.";
  return null;
};

const defaultPlanOptions: PlanOptions = {
  is_artist: false,
  is_memo: false,
  is_multi_schedule: false,
  is_guerrilla: false,
  is_offline_memo: false,
};

const optionLabels: Record<keyof PlanOptions, string> = {
  is_artist: "아티스트",
  is_memo: "메모",
  is_multi_schedule: "다중 스케줄",
  is_guerrilla: "게릴라",
  is_offline_memo: "오프라인 메모",
};

function formatRoyaltyRule(rule: ArtistRoyaltyRule | null): string {
  if (!rule) {
    return "미설정";
  }

  if (rule.royalty_type === "fixed") {
    return `₩${Math.round(rule.royalty_value).toLocaleString("ko-KR")}`;
  }

  return `${rule.royalty_value}%`;
}

interface ProductRoyaltyRuleEditorProps {
  item: TemplateProductRoyaltySettingsArtist;
  onSave: (
    item: TemplateProductRoyaltySettingsArtist,
    data: RoyaltyRuleInput,
  ) => Promise<void>;
  disabled?: boolean;
}

function ProductRoyaltyRuleEditor({
  item,
  onSave,
  disabled,
}: ProductRoyaltyRuleEditorProps) {
  const [royaltyType, setRoyaltyType] = useState<RoyaltyRuleType>(
    item.templateRule?.royalty_type === "fixed" ? "fixed" : "percentage",
  );
  const [royaltyValue, setRoyaltyValue] = useState(
    item.templateRule ? String(item.templateRule.royalty_value) : "",
  );

  useEffect(() => {
    setRoyaltyType(
      item.templateRule?.royalty_type === "fixed" ? "fixed" : "percentage",
    );
    setRoyaltyValue(
      item.templateRule ? String(item.templateRule.royalty_value) : "",
    );
  }, [item.templateRule]);

  const save = async () => {
    const value = Number(royaltyValue);

    if (!Number.isFinite(value) || value < 0) {
      alert("로열티 값은 0 이상의 숫자로 입력해주세요.");
      return;
    }

    if (royaltyType === "percentage" && value > 100) {
      alert("비율 로열티는 100%를 초과할 수 없습니다.");
      return;
    }

    await onSave(item, {
      royaltyType,
      royaltyValue: value,
    });
  };

  const remove = async () => {
    if (!item.templateRule) {
      return;
    }

    if (!confirm("템플릿 로열티 override를 삭제하시겠습니까?")) {
      return;
    }

    await onSave(item, {
      royaltyType: null,
      royaltyValue: null,
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={royaltyType}
        onChange={(event) =>
          setRoyaltyType(event.target.value as RoyaltyRuleType)
        }
        className="px-2 py-1.5 border border-[#DCC7B7] rounded-md text-xs bg-white"
        disabled={disabled}
      >
        <option value="percentage">비율</option>
        <option value="fixed">고정</option>
      </select>
      <input
        type="number"
        min={0}
        max={royaltyType === "percentage" ? 100 : undefined}
        step={royaltyType === "percentage" ? 0.1 : 1}
        value={royaltyValue}
        onChange={(event) => setRoyaltyValue(event.target.value)}
        className="w-24 px-2 py-1.5 border border-[#DCC7B7] rounded-md text-xs text-right bg-white"
        placeholder={royaltyType === "percentage" ? "30" : "10000"}
        disabled={disabled}
      />
      <span className="text-xs text-[#7A685A]">
        {royaltyType === "percentage" ? "%" : "원"}
      </span>
      <button
        type="button"
        onClick={save}
        disabled={disabled}
        className="px-2.5 py-1.5 rounded-md bg-[#D88A4A] text-white text-xs hover:bg-[#C97A3A] disabled:opacity-50"
      >
        저장
      </button>
      <button
        type="button"
        onClick={remove}
        disabled={disabled || !item.templateRule}
        className="px-2.5 py-1.5 rounded-md border border-[#DCC7B7] text-[#6D594D] text-xs hover:bg-[#F5ECE5] disabled:opacity-50"
      >
        삭제
      </button>
    </div>
  );
}

function TemplateProductEditorContent() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnToHub = searchParams.get("returnTo") === "template-hub";
  const returnPath = returnToHub ? "/admin/template-hub" : "/admin/templates";
  const params = useParams();
  const templateId = params?.templateId as string;

  const {
    data: template,
    isLoading: templateLoading,
    error: templateError,
  } = useAdminTemplate(templateId);
  const { data: artists = [] } = useAdminArtists({ isActive: true });

  const createProductMutation = useCreateShopTemplate();
  const updateTemplateMutation = useUpdateAdminTemplate();
  const updateProductMutation = useUpdateShopTemplate();
  const createPlanMutation = useCreateTemplatePlan();
  const updatePlanMutation = useUpdateTemplatePlan();
  const deletePlanMutation = useDeleteTemplatePlan();
  const updateTemplateArtistsMutation = useUpdateTemplateArtists();
  const uploadCatalogCoverMutation = useUploadCatalogCover();
  const deleteCatalogCoverMutation = useDeleteCatalogCover();
  const { data: templateRoyaltySettings } =
    useRoyaltySettingsTemplate(templateId);
  const updateTemplateRoyaltyRuleMutation = useUpdateTemplateRoyaltyRule();

  const [productFormData, setProductFormData] = useState<ProductForm>({
    templateName: "",
    templateDescription: "",
    title: "",
    detailed_description: "",
    litePrice: null,
    proPrice: 25000,
    accessDays: null,
    sale: emptySaleForm,
    features: [
      "고화질 시간표 템플릿",
      "커스터마이징 가능한 소스 파일",
      "사용 가이드",
    ],
    requirements: "웹 브라우저만 있으면 사용 가능",
    purchase_instructions: "결제 확인 후 1-2일 이내 권한 부여",
    templateOptions: defaultPlanOptions,
  });
  const updateSale = (patch: Partial<SaleForm>) =>
    setProductFormData((prev) => ({
      ...prev,
      sale: { ...prev.sale, ...patch },
    }));
  const [selectedArtistIds, setSelectedArtistIds] = useState<string[]>([]);
  const [primaryArtistId, setPrimaryArtistId] = useState<string | null>(null);
  const [artistSearchTerm, setArtistSearchTerm] = useState("");
  const [formInitializing, setFormInitializing] = useState(true);
  const [selectedCoverFile, setSelectedCoverFile] = useState<File | null>(null);
  const [selectedCoverPreviewUrl, setSelectedCoverPreviewUrl] = useState<
    string | null
  >(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (selectedCoverPreviewUrl) {
        URL.revokeObjectURL(selectedCoverPreviewUrl);
      }
    };
  }, [selectedCoverPreviewUrl]);

  const temisArtistOption = useMemo(
    () => artists.find((artist) => artist.slug === "temis"),
    [artists],
  );
  const artistById = useMemo(() => {
    const map = new Map<string, Artist>();

    for (const artist of artists) {
      map.set(artist.id, artist);
    }

    for (const relation of template?.template_artists || []) {
      if (relation.artist) {
        map.set(relation.artist_id, relation.artist);
      }
    }

    return map;
  }, [artists, template?.template_artists]);

  const searchedArtists = useMemo(() => {
    const term = artistSearchTerm.trim().toLowerCase();
    if (term.length < 2) {
      return [];
    }

    return artists.filter((artist) => {
      const name = artist.name?.toLowerCase() || "";
      const bio = artist.bio?.toLowerCase() || "";
      const slug = artist.slug?.toLowerCase() || "";
      return name.includes(term) || bio.includes(term) || slug.includes(term);
    });
  }, [artists, artistSearchTerm]);

  const selectedArtists = useMemo(
    () =>
      selectedArtistIds.map((artistId) => ({
        artistId,
        artist: artistById.get(artistId) || null,
      })),
    [artistById, selectedArtistIds],
  );

  const hasProduct = (item: TemplateWithShopTemplateAndPlans) =>
    item.shop_templates && item.shop_templates.length > 0;

  const getShopTemplate = (item: TemplateWithShopTemplateAndPlans) =>
    item.shop_templates?.[0] || null;

  const isSelling = (item: TemplateWithShopTemplateAndPlans) =>
    Boolean(getShopTemplate(item)?.is_shop_visible);

  const applyArtistSelectionFromTemplate = (
    item: TemplateWithShopTemplateAndPlans,
  ) => {
    const relations = (item.template_artists || []).slice().sort((a, b) => {
      if (a.is_primary === b.is_primary) {
        return (a.display_order || 0) - (b.display_order || 0);
      }
      return a.is_primary ? -1 : 1;
    });

    const artistIds = relations.map((relation) => relation.artist_id);
    const primary = relations.find(
      (relation) => relation.is_primary,
    )?.artist_id;

    setSelectedArtistIds(artistIds);
    setPrimaryArtistId(primary || artistIds[0] || null);
  };

  useEffect(() => {
    if (!template) {
      return;
    }

    let active = true;

    const initializeForm = async () => {
      setFormInitializing(true);
      setArtistSearchTerm("");

      applyArtistSelectionFromTemplate(template);

      const templateKind = resolveConsumerTemplateKind(
        template.template_engine,
        template.template_kind,
      );
      const isThumbnailTemplate = templateKind === "thumbnail";

      const product = template.shop_templates?.[0];
      if (!product) {
        if (active) {
          setProductFormData({
            templateName: template.name || "",
            templateDescription: template.description || "",
            title: template.name,
            detailed_description: "",
            litePrice: null,
            proPrice: 25000,
            accessDays: null,
            sale: emptySaleForm,
            features: [
              "고화질 시간표 템플릿",
              "커스터마이징 가능한 소스 파일",
              "사용 가이드",
            ],
            requirements: "웹 브라우저만 있으면 사용 가능",
            purchase_instructions: "결제 확인 후 1-2일 이내 권한 부여",
            templateOptions: defaultPlanOptions,
          });
          setFormInitializing(false);
        }
        return;
      }

      try {
        const { plans } = await AdminTemplateService.getTemplatePlans(
          product.id,
        );
        const proPlan = plans.find((p) => p.plan === "pro");
        const litePlan = plans.find((p) => p.plan === "lite");

        if (!active) {
          return;
        }

        setProductFormData({
          templateName: template.name || "",
          templateDescription: template.description || "",
          title: product.title || template.name,
          detailed_description: product.detailed_description || "",
          litePrice: litePlan?.price ?? null,
          proPrice: proPlan?.price ?? litePlan?.price ?? 25000,
          accessDays: proPlan?.access_days ?? litePlan?.access_days ?? null,
          sale: saleFormFromPlans(litePlan, proPlan),
          features: product.features || [],
          requirements: product.requirements || "",
          purchase_instructions: product.purchase_instructions || "",
          templateOptions: isThumbnailTemplate
            ? defaultPlanOptions
            : {
                is_artist: product.is_artist || false,
                is_memo: product.is_memo || false,
                is_multi_schedule: product.is_multi_schedule || false,
                is_guerrilla: product.is_guerrilla || false,
                is_offline_memo: product.is_offline_memo || false,
              },
        });
      } catch (error) {
        console.error("상품 편집 초기화 실패:", error);
      } finally {
        if (active) {
          setFormInitializing(false);
        }
      }
    };

    initializeForm();

    return () => {
      active = false;
    };
  }, [template]);

  const handleTemplateOptionToggle = (optionKey: keyof PlanOptions) => {
    setProductFormData((prev) => ({
      ...prev,
      templateOptions: {
        ...prev.templateOptions,
        [optionKey]: !prev.templateOptions[optionKey],
      },
    }));
  };

  const handleArtistToggle = (artistId: string, checked: boolean) => {
    setSelectedArtistIds((prev) => {
      if (checked) {
        const next = prev.includes(artistId) ? prev : [...prev, artistId];
        if (!primaryArtistId) {
          setPrimaryArtistId(artistId);
        }
        return next;
      }

      const next = prev.filter((id) => id !== artistId);
      if (primaryArtistId === artistId) {
        setPrimaryArtistId(next[0] || null);
      }
      return next;
    });
  };

  const handleAssignTemisArtist = () => {
    if (!temisArtistOption) {
      alert("'테미스' 시스템 작가를 찾을 수 없습니다.");
      return;
    }

    setSelectedArtistIds([temisArtistOption.id]);
    setPrimaryArtistId(temisArtistOption.id);
  };

  const clearSelectedCover = () => {
    setSelectedCoverFile(null);
    setSelectedCoverPreviewUrl(null);
    if (coverFileInputRef.current) {
      coverFileInputRef.current.value = "";
    }
  };

  const handleCoverFileChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size <= 0 ||
      file.size > 10 * 1000 * 1000
    ) {
      alert(
        "대표 이미지는 PNG, JPEG, WebP 형식의 10MB 이하 파일만 업로드할 수 있습니다.",
      );
      event.currentTarget.value = "";
      return;
    }

    setSelectedCoverFile(file);
    setSelectedCoverPreviewUrl(URL.createObjectURL(file));
  };

  const handleCoverUpload = async () => {
    if (!selectedCoverFile) {
      alert("먼저 대표 이미지 파일을 선택해주세요.");
      return;
    }

    try {
      const result = await uploadCatalogCoverMutation.mutateAsync({
        templateId,
        file: selectedCoverFile,
      });
      clearSelectedCover();
      alert(
        result.cleanupWarning
          ? "대표 이미지를 등록했지만 이전 이미지 정리에 실패했습니다. 운영 cleanup 대상입니다."
          : "대표 이미지가 등록되었습니다.",
      );
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "대표 이미지 업로드에 실패했습니다.",
      );
    }
  };

  const handleCoverDelete = async () => {
    if (!template?.thumbnail_url) return;
    if (
      !confirm("대표 이미지를 삭제하고 종류별 placeholder를 사용하시겠습니까?")
    ) {
      return;
    }

    try {
      const result = await deleteCatalogCoverMutation.mutateAsync(templateId);
      clearSelectedCover();
      alert(
        result.cleanupWarning
          ? "대표 이미지를 삭제했지만 R2 이전 파일 정리에 실패했습니다. 운영 cleanup 대상입니다."
          : "대표 이미지가 삭제되었습니다.",
      );
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "대표 이미지 삭제에 실패했습니다.",
      );
    }
  };

  const isStudioCatalogTemplate =
    template?.template_engine === "studio" &&
    (template.template_kind === "timetable" ||
      template.template_kind === "thumbnail");
  const catalogCoverKind =
    template?.template_kind === "thumbnail" ? "thumbnail" : "timetable";
  const editorTemplateKind = resolveConsumerTemplateKind(
    template?.template_engine,
    template?.template_kind,
  );
  const isThumbnailProduct = editorTemplateKind === "thumbnail";

  const previewTemplate = useMemo<ShopTemplateDetailData | null>(() => {
    if (!template) {
      return null;
    }

    const now = new Date().toISOString();
    const existingShopTemplate = template.shop_templates?.[0];
    const previewShopTemplateId =
      existingShopTemplate?.id || `preview-shop-${template.id}`;
    const normalizedPrimaryArtistId =
      selectedArtistIds.length === 0
        ? null
        : selectedArtistIds.includes(primaryArtistId || "")
          ? primaryArtistId
          : selectedArtistIds[0];

    const previewTemplateArtists: ShopTemplateDetailData["template_artists"] =
      selectedArtistIds.map((artistId, index) => ({
        id: `preview-template-artist-${artistId}`,
        template_id: template.id,
        artist_id: artistId,
        role: "creator",
        is_primary: normalizedPrimaryArtistId === artistId,
        display_order: index,
        created_at: now,
        artist: artistById.get(artistId) || null,
      }));

    const previewOptions = isThumbnailProduct
      ? defaultPlanOptions
      : productFormData.templateOptions;
    const planAccessDays = template.is_public
      ? productFormData.accessDays
      : null;
    const previewPlans: ShopTemplateDetailData["template_plans"] = [
      ...(isThumbnailProduct || productFormData.litePrice === null
        ? []
        : [
            {
              id: `preview-plan-lite-${template.id}`,
              shop_template_id: previewShopTemplateId,
              plan: "lite" as const,
              price: productFormData.litePrice,
              access_days: planAccessDays,
              ...buildPlanSaleFields(
                productFormData.sale,
                productFormData.sale.litePrice,
              ),
              created_at: now,
              updated_at: now,
              ...previewOptions,
            },
          ]),
      {
        id: `preview-plan-pro-${template.id}`,
        shop_template_id: previewShopTemplateId,
        plan: "pro",
        price: productFormData.proPrice,
        access_days: planAccessDays,
        ...buildPlanSaleFields(
          productFormData.sale,
          productFormData.sale.proPrice,
        ),
        created_at: now,
        updated_at: now,
        ...previewOptions,
      },
    ];

    return {
      id: previewShopTemplateId,
      template_id: template.id,
      title: productFormData.title,
      detailed_description: productFormData.detailed_description,
      features: productFormData.features,
      requirements: productFormData.requirements,
      purchase_instructions: productFormData.purchase_instructions,
      is_shop_visible: true,
      created_at: existingShopTemplate?.created_at || now,
      updated_at: now,
      ...previewOptions,
      templates: {
        id: template.id,
        created_at: template.created_at,
        created_by: template.created_by,
        updated_at: template.updated_at,
        name: productFormData.templateName || template.name,
        description: productFormData.templateDescription,
        detailed_description: template.detailed_description,
        thumbnail_url: template.thumbnail_url,
        is_public: template.is_public,
        is_shop_visible: template.is_shop_visible,
        status: template.status,
        template_engine: template.template_engine,
        template_kind: template.template_kind,
      },
      template_plans: previewPlans,
      template_artists: previewTemplateArtists,
    };
  }, [
    artistById,
    isThumbnailProduct,
    primaryArtistId,
    productFormData,
    selectedArtistIds,
    template,
  ]);

  const handleOpenShopPreview = () => {
    if (!previewTemplate || typeof window === "undefined") {
      return;
    }

    try {
      const previewKey = `shop-preview:${template?.id || "unknown"}:${Date.now()}`;
      localStorage.setItem(
        previewKey,
        JSON.stringify({
          template: previewTemplate,
          createdAt: Date.now(),
        }),
      );

      window.open(
        `/shop/preview?previewKey=${encodeURIComponent(previewKey)}`,
        "_blank",
        "noopener,noreferrer",
      );
    } catch (error) {
      console.error("상점 미리보기 열기 실패:", error);
      alert("상점 미리보기 창을 열 수 없습니다.");
    }
  };

  const productLoading =
    updateTemplateMutation.isPending ||
    createProductMutation.isPending ||
    updateProductMutation.isPending ||
    createPlanMutation.isPending ||
    updatePlanMutation.isPending ||
    deletePlanMutation.isPending ||
    updateTemplateArtistsMutation.isPending ||
    uploadCatalogCoverMutation.isPending ||
    deleteCatalogCoverMutation.isPending;

  const saveTemplateRoyaltyRule = async (
    item: TemplateProductRoyaltySettingsArtist,
    data: RoyaltyRuleInput,
  ) => {
    try {
      await updateTemplateRoyaltyRuleMutation.mutateAsync({
        templateId,
        artistId: item.artistId,
        data,
      });
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "저장 중 오류가 발생했습니다.",
      );
    }
  };

  const handleProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!template) return;

    const saleError = validateSaleForm(
      productFormData.sale,
      isThumbnailProduct ? null : productFormData.litePrice,
      productFormData.proPrice,
    );
    if (saleError) {
      alert(saleError);
      return;
    }

    try {
      const product = template.shop_templates?.[0];
      const isEditing = !!product;
      const normalizedOptions = isThumbnailProduct
        ? defaultPlanOptions
        : productFormData.templateOptions;

      await updateTemplateMutation.mutateAsync({
        templateId: template.id,
        data: {
          name: productFormData.templateName,
          description: productFormData.templateDescription,
        },
      });

      const productData = {
        title: productFormData.title,
        detailed_description: productFormData.detailed_description,
        features: productFormData.features,
        requirements: productFormData.requirements,
        purchase_instructions: productFormData.purchase_instructions,
        is_shop_visible: isEditing ? product.is_shop_visible : false,
        ...normalizedOptions,
      };

      let shopTemplateId: string;

      if (isEditing) {
        await updateProductMutation.mutateAsync({
          productId: product.id,
          data: productData,
        });
        shopTemplateId = product.id;
      } else {
        const createdShopTemplate = await createProductMutation.mutateAsync({
          ...productData,
          template_id: template.id,
        });
        shopTemplateId = createdShopTemplate.id;
      }

      const submitAccessDays = template.is_public
        ? productFormData.accessDays
        : null;
      const { plans } =
        await AdminTemplateService.getTemplatePlans(shopTemplateId);
      const proPlan = plans.find((p) => p.plan === "pro");
      const litePlan = plans.find((p) => p.plan === "lite");
      const proSaleFields = buildPlanSaleFields(
        productFormData.sale,
        productFormData.sale.proPrice,
      );
      const liteSaleFields = buildPlanSaleFields(
        productFormData.sale,
        productFormData.sale.litePrice,
      );

      if (proPlan) {
        await updatePlanMutation.mutateAsync({
          planId: proPlan.id,
          data: {
            price: productFormData.proPrice,
            access_days: submitAccessDays,
            ...proSaleFields,
            ...normalizedOptions,
          },
        });
      } else {
        await createPlanMutation.mutateAsync({
          shop_template_id: shopTemplateId,
          plan: "pro",
          price: productFormData.proPrice,
          access_days: submitAccessDays,
          ...proSaleFields,
          ...normalizedOptions,
        });
      }

      if (isThumbnailProduct) {
        if (litePlan) {
          await deletePlanMutation.mutateAsync(litePlan.id);
        }
      } else if (productFormData.litePrice !== null) {
        if (litePlan) {
          await updatePlanMutation.mutateAsync({
            planId: litePlan.id,
            data: {
              price: productFormData.litePrice,
              access_days: submitAccessDays,
              ...liteSaleFields,
              ...normalizedOptions,
            },
          });
        } else {
          await createPlanMutation.mutateAsync({
            shop_template_id: shopTemplateId,
            plan: "lite",
            price: productFormData.litePrice,
            access_days: submitAccessDays,
            ...liteSaleFields,
            ...normalizedOptions,
          });
        }
      } else if (litePlan) {
        await deletePlanMutation.mutateAsync(litePlan.id);
      }

      const normalizedPrimaryArtistId =
        selectedArtistIds.length === 0
          ? null
          : selectedArtistIds.includes(primaryArtistId || "")
            ? primaryArtistId
            : selectedArtistIds[0];

      await updateTemplateArtistsMutation.mutateAsync({
        templateId: template.id,
        relations: selectedArtistIds.map((artistId, index) => ({
          artist_id: artistId,
          role: "creator",
          is_primary: normalizedPrimaryArtistId === artistId,
          display_order: index,
        })),
      });

      alert("상품 정보가 저장되었습니다.");
      if (window.history.length > 1) {
        router.back();
      } else {
        router.push(returnPath);
      }
    } catch (error) {
      console.error("Product submit error:", error);
      alert(error instanceof Error ? error.message : "오류가 발생했습니다.");
    }
  };

  if (authLoading || templateLoading || formInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-timetable-form-bg">
        <div className="text-center">
          <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto" />
          <p className="mt-3 text-dark-gray/70">
            상품 편집 화면을 준비하는 중...
          </p>
        </div>
      </div>
    );
  }

  if (!user?.isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-timetable-form-bg">
        <div className="bg-white border border-[#E8D8CB] rounded-2xl p-8 text-center max-w-md">
          <h2 className="text-xl font-semibold text-[#3B3028]">
            접근 권한 없음
          </h2>
          <p className="text-sm text-[#6A5648] mt-2">
            관리자 권한이 필요한 페이지입니다.
          </p>
          <button
            type="button"
            onClick={() => router.push(returnPath)}
            className="mt-4 px-4 py-2 rounded-lg bg-[#D88A4A] text-white hover:bg-[#C97A3A] transition-colors"
          >
            관리자 페이지로 이동
          </button>
        </div>
      </div>
    );
  }

  if (templateError || !template) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-timetable-form-bg">
        <div className="bg-white border border-[#E8D8CB] rounded-2xl p-8 text-center max-w-md">
          <h2 className="text-xl font-semibold text-[#3B3028]">
            템플릿을 찾을 수 없습니다
          </h2>
          <p className="text-sm text-[#6A5648] mt-2">
            {templateError instanceof Error
              ? templateError.message
              : "템플릿 정보를 불러오지 못했습니다."}
          </p>
          <button
            type="button"
            onClick={() => router.push(returnPath)}
            className="mt-4 px-4 py-2 rounded-lg bg-[#D88A4A] text-white hover:bg-[#C97A3A] transition-colors"
          >
            관리자 페이지로 이동
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-timetable-form-bg py-5 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-[1680px]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                router.back();
              } else {
                router.push(returnPath);
              }
            }}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[#DFCDBF] bg-[#F8EDE4] text-[#5A493E] hover:bg-[#F1E2D5] transition-colors text-sm font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            {returnToHub ? "판매 관리로 돌아가기" : "템플릿 관리로 돌아가기"}
          </button>
          <span className="hidden lg:inline text-xs text-[#7A685A]">
            데스크톱에서는 오른쪽에서 실시간 상세페이지 미리보기를 확인할 수
            있습니다.
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.02fr)_minmax(460px,0.98fr)] gap-6 items-start">
          <form
            onSubmit={handleProductSubmit}
            className="rounded-2xl border border-[#E8D8CB] bg-[#FFFDFB] shadow-[0_20px_60px_-28px_rgba(92,65,44,0.35)]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E8D8CB] bg-gradient-to-r from-[#FFF9F3] via-[#FBF1E8] to-[#F7E6D6] px-5 py-5 sm:px-8">
              <div>
                <h1 className="text-lg sm:text-xl font-semibold text-dark-gray">
                  {hasProduct(template) ? "상품 정보 수정" : "상품 등록"}
                </h1>
                <p className="text-sm text-[#6A5648] mt-1">
                  상점 상세 노출 정보와 판매 설정을 한 번에 관리합니다.
                </p>
                <div className="mt-2">
                  {isSelling(template) ? (
                    <span className="inline-flex px-2.5 py-1 text-xs font-semibold rounded-full bg-[#F5D9C2] text-[#8D4A20]">
                      판매 단계: 판매 중
                    </span>
                  ) : (
                    <span className="inline-flex px-2.5 py-1 text-xs font-semibold rounded-full bg-[#F2E4D5] text-[#935124]">
                      판매 단계: 판매 대기
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="px-5 py-6 sm:px-8 space-y-6">
              <div className="rounded-xl border border-[#E7D7C9] bg-[#FAF2EA] px-4 py-3">
                <div className="text-xs font-medium text-[#8A725F] uppercase tracking-wide">
                  선택된 템플릿
                </div>
                <div className="mt-3 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                      템플릿 이름 *
                    </label>
                    <input
                      type="text"
                      required
                      value={productFormData.templateName}
                      onChange={(e) =>
                        setProductFormData((prev) => ({
                          ...prev,
                          templateName: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                      placeholder="템플릿 이름을 입력하세요"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                      템플릿 설명
                    </label>
                    <textarea
                      value={productFormData.templateDescription}
                      onChange={(e) =>
                        setProductFormData((prev) => ({
                          ...prev,
                          templateDescription: e.target.value,
                        }))
                      }
                      rows={2}
                      className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                      placeholder="템플릿 설명을 입력하세요"
                      maxLength={200}
                    />
                  </div>
                </div>
                {selectedArtistIds.length === 0 && (
                  <div className="mt-2 text-xs text-red-600">
                    현재 작가 미연결 상태입니다. 이 상태에서는 판매 시작이
                    불가합니다.
                  </div>
                )}
              </div>

              <section className="rounded-xl border border-[#E8D8CB] bg-[#FFFAF6] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#3B3028]">
                      카탈로그 대표 이미지
                    </h3>
                    <p className="mt-1 text-xs text-[#7A685A]">
                      마이페이지와 상점에서 함께 사용하는 상품 대표
                      이미지입니다. 사용자 썸네일 결과물은 여기에 저장하지
                      않습니다.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#F5ECE5] px-2.5 py-1 text-xs font-semibold text-[#7A685A]">
                    {isStudioCatalogTemplate
                      ? catalogCoverKind === "thumbnail"
                        ? "Studio 썸네일"
                        : "Studio 시간표"
                      : "Legacy 정적 cover"}
                  </span>
                </div>

                {isStudioCatalogTemplate ? (
                  <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,220px)_1fr] md:items-start">
                    <TemplateCover
                      alt={template.name}
                      className="aspect-video rounded-lg border border-[#E8D8CB]"
                      kind={catalogCoverKind}
                      src={
                        selectedCoverPreviewUrl ||
                        template.thumbnail_url ||
                        null
                      }
                    />
                    <div className="space-y-3">
                      <label className="block text-sm font-medium text-[#5F4F44]">
                        이미지 파일
                        <input
                          ref={coverFileInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="mt-2 block w-full rounded-lg border border-[#DCC7B7] bg-white px-3 py-2 text-sm text-[#5F4F44] file:mr-3 file:rounded-md file:border-0 file:bg-[#F5ECE5] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#6D594D]"
                          onChange={handleCoverFileChange}
                          disabled={productLoading}
                        />
                      </label>
                      <p className="text-xs leading-5 text-[#7A685A]">
                        PNG, JPEG, WebP · 최대 10MB · 권장 비율 16:9 (1280×720)
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCoverUpload()}
                          disabled={!selectedCoverFile || productLoading}
                          className="rounded-lg bg-[#D88A4A] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#C97A3A] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {uploadCatalogCoverMutation.isPending
                            ? "업로드 중..."
                            : "대표 이미지 등록"}
                        </button>
                        <button
                          type="button"
                          onClick={clearSelectedCover}
                          disabled={!selectedCoverFile || productLoading}
                          className="rounded-lg border border-[#DCC7B7] bg-white px-3 py-2 text-sm font-medium text-[#6D594D] hover:bg-[#F5ECE5] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          선택 취소
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCoverDelete()}
                          disabled={!template.thumbnail_url || productLoading}
                          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {deleteCatalogCoverMutation.isPending
                            ? "삭제 중..."
                            : "대표 이미지 삭제"}
                        </button>
                      </div>
                      <p className="text-xs text-[#8A725F]">
                        교체 시 새 이미지와 DB 갱신을 먼저 완료한 뒤 기존 관리
                        R2 자산을 정리합니다. 정리에 실패하면 운영 cleanup
                        대상으로 기록합니다.
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 rounded-lg border border-[#E7D7C9] bg-[#FAF2EA] p-3 text-xs leading-5 text-[#7A685A]">
                    Legacy 템플릿은 기존 정적 cover와 fallback을 유지합니다. 이
                    화면에서는 Legacy 사용자 결과물이나 정적 파일을 catalog
                    cover로 교체하지 않습니다.
                  </p>
                )}
              </section>

              <section className="rounded-xl border border-[#E8D8CB] bg-[#FFFAF6] p-4 sm:p-5">
                <h3 className="text-sm font-semibold text-[#3B3028] mb-4">
                  상점 기본 정보
                </h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-[#5F4F44] mb-1.5">
                      상품명 *
                    </label>
                    <input
                      type="text"
                      required
                      value={productFormData.title}
                      onChange={(e) =>
                        setProductFormData((prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2.5 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                      placeholder="상품명을 입력하세요"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#5F4F44] mb-1.5">
                      상점 전용 상세 설명
                    </label>
                    <textarea
                      value={productFormData.detailed_description}
                      onChange={(e) =>
                        setProductFormData((prev) => ({
                          ...prev,
                          detailed_description: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2.5 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                      rows={5}
                      placeholder="상점에 표시될 자세한 설명을 입력하세요"
                      maxLength={2000}
                    />
                    <div className="mt-1 text-xs text-[#7A685A]">
                      줄바꿈은 자동 반영됩니다. 최대 2000자
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#5F4F44] mb-1.5">
                      구매 안내사항
                    </label>
                    <textarea
                      value={productFormData.purchase_instructions}
                      onChange={(e) =>
                        setProductFormData((prev) => ({
                          ...prev,
                          purchase_instructions: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2.5 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                      rows={3}
                      placeholder="결제 확인 후 1-2일 이내 권한 부여"
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-[#E8D8CB] bg-[#FFFAF6] p-4 sm:p-5">
                <h3 className="text-sm font-semibold text-[#3B3028] mb-1">
                  작가 연결
                </h3>
                <p className="text-xs text-[#7A685A] mb-4">
                  이 템플릿에 연결할 작가를 선택하고 대표 작가를 지정하세요.
                </p>

                {artists.length === 0 ? (
                  <div className="text-sm text-[#7A685A] bg-[#F9F1E8] border border-[#E7D7C9] rounded-lg p-3">
                    등록된 작가가 없습니다. 먼저 작가 관리 탭에서 작가를 등록해
                    주세요.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <input
                      value={artistSearchTerm}
                      onChange={(e) => setArtistSearchTerm(e.target.value)}
                      placeholder="작가 검색 (이름/소개/슬러그, 2자 이상)"
                      className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                    />

                    {artistSearchTerm.trim().length < 2 ? (
                      <p className="text-xs text-[#7A685A]">
                        검색어를 2자 이상 입력하면 작가 목록이 표시됩니다.
                      </p>
                    ) : searchedArtists.length === 0 ? (
                      <div className="text-sm text-[#7A685A] bg-[#F9F1E8] border border-[#E7D7C9] rounded-lg p-3">
                        검색 결과가 없습니다.
                      </div>
                    ) : (
                      <div className="max-h-64 overflow-y-auto space-y-2.5 pr-1">
                        {searchedArtists.map((artist) => {
                          const checked = selectedArtistIds.includes(artist.id);
                          return (
                            <div
                              key={artist.id}
                              className={`rounded-lg border p-3 flex items-center justify-between gap-3 ${
                                checked
                                  ? "border-[#E3B58D] bg-[#FDF2E8]"
                                  : "border-[#E8D8CB] bg-[#FFFDFB]"
                              }`}
                            >
                              <label className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    handleArtistToggle(
                                      artist.id,
                                      e.target.checked,
                                    )
                                  }
                                  className="w-4 h-4 text-orange-600 border-[#CFB9A8] rounded focus:ring-[#E6AD82]"
                                />
                                <span className="text-sm text-[#3F342D] truncate">
                                  {artist.name}
                                </span>
                              </label>
                              <label className="flex items-center gap-1 text-xs text-[#7A685A]">
                                <input
                                  type="radio"
                                  name="primary-artist"
                                  disabled={!checked}
                                  checked={
                                    checked && primaryArtistId === artist.id
                                  }
                                  onChange={() => setPrimaryArtistId(artist.id)}
                                  className="w-4 h-4 text-orange-600 border-[#CFB9A8] focus:ring-[#E6AD82]"
                                />
                                대표
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="rounded-lg border border-[#E8D8CB] bg-[#FFFDFB] p-3">
                      <p className="text-xs font-medium text-[#6E5A4D] mb-2">
                        선택된 작가 {selectedArtists.length}명
                      </p>
                      {selectedArtists.length === 0 ? (
                        <p className="text-xs text-[#7A685A]">
                          아직 연결된 작가가 없습니다.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedArtists.map(({ artistId, artist }) => (
                            <div
                              key={artistId}
                              className="rounded-md border border-[#E8D8CB] bg-white px-3 py-2 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-sm text-[#3F342D] truncate">
                                  {artist?.name ||
                                    `알 수 없는 작가 (${artistId})`}
                                </p>
                                {artist?.slug && (
                                  <p className="text-xs text-[#7A685A] truncate">
                                    @{artist.slug}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-3">
                                <label className="flex items-center gap-1 text-xs text-[#7A685A]">
                                  <input
                                    type="radio"
                                    name="selected-primary-artist"
                                    checked={primaryArtistId === artistId}
                                    onChange={() =>
                                      setPrimaryArtistId(artistId)
                                    }
                                    className="w-4 h-4 text-orange-600 border-[#CFB9A8] focus:ring-[#E6AD82]"
                                  />
                                  대표
                                </label>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleArtistToggle(artistId, false)
                                  }
                                  className="text-xs text-red-600 hover:text-red-700"
                                >
                                  해제
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {selectedArtistIds.length === 0 && (
                  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
                    <p className="text-xs text-red-700">
                      미연결 상태는 판매 불가입니다. &apos;테미스&apos; 또는
                      실제 작가를 연결해 주세요.
                    </p>
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={handleAssignTemisArtist}
                        disabled={!temisArtistOption}
                        className="px-3 py-1.5 text-xs font-medium rounded-md bg-white border border-red-200 text-red-700 hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {temisArtistOption
                          ? "'테미스'로 빠르게 연결"
                          : "'테미스' 시스템 작가를 찾을 수 없음"}
                      </button>
                    </div>
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-[#E8D8CB] bg-[#FFFAF6] p-4 sm:p-5">
                <h3 className="text-sm font-semibold text-[#3B3028] mb-1">
                  템플릿 로열티
                </h3>
                <p className="text-xs text-[#7A685A] mb-4">
                  이 상품에서만 적용할 작가별 로열티 override를 설정합니다.
                  비워두면 작가 기본 로열티가 적용됩니다.
                </p>

                {(templateRoyaltySettings?.artists.length || 0) === 0 ? (
                  <div className="text-sm text-[#7A685A] bg-[#F9F1E8] border border-[#E7D7C9] rounded-lg p-3">
                    저장된 작가 연결이 없습니다. 작가 연결을 저장한 뒤 템플릿
                    로열티를 설정할 수 있습니다.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {templateRoyaltySettings?.artists.map((item) => (
                      <div
                        key={item.artistId}
                        className="rounded-lg border border-[#E8D8CB] bg-[#FFFDFB] p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="text-sm font-medium text-[#3F342D]">
                              {item.artistName}
                            </div>
                            <div className="text-xs text-[#7A685A] mt-1">
                              작가 기본 {formatRoyaltyRule(item.defaultRule)} ·
                              현재 적용{" "}
                              {item.appliedSource === "template"
                                ? "템플릿"
                                : item.appliedSource === "artist"
                                  ? "작가 기본"
                                  : "미설정"}{" "}
                              {formatRoyaltyRule(item.appliedRule)}
                            </div>
                          </div>
                          <ProductRoyaltyRuleEditor
                            item={item}
                            onSave={saveTemplateRoyaltyRule}
                            disabled={
                              updateTemplateRoyaltyRuleMutation.isPending
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-[#E8D8CB] bg-[#FFFAF6] p-4 sm:p-5">
                <h3 className="text-sm font-semibold text-[#3B3028] mb-1">
                  {isThumbnailProduct ? "썸네일 상품 설정" : "시간표 상품 설정"}
                </h3>
                <p className="text-xs text-[#7A685A] mb-4">
                  {isThumbnailProduct
                    ? "썸네일 상품은 PRO 단일 플랜으로 판매됩니다. 시간표 전용 옵션은 제공하지 않습니다."
                    : "시간표 상품은 LITE와 PRO 플랜을 선택적으로 운영할 수 있습니다."}
                </p>

                <div
                  className={`grid gap-4 ${isThumbnailProduct ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"}`}
                >
                  {!isThumbnailProduct && (
                    <div>
                      <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                        LITE 판매 가격 (원)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={productFormData.litePrice ?? ""}
                        onChange={(e) =>
                          setProductFormData((prev) => ({
                            ...prev,
                            litePrice:
                              e.target.value === ""
                                ? null
                                : parseInt(e.target.value, 10) || 0,
                          }))
                        }
                        className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                        placeholder="선택 사항"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                      PRO 판매 가격 (원) *
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={productFormData.proPrice}
                      onChange={(e) =>
                        setProductFormData((prev) => ({
                          ...prev,
                          proPrice: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                      className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                    />
                  </div>
                </div>

                {template.is_public && (
                  <div className="mt-4">
                    <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                      이용 기간 (일)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="3650"
                      step="1"
                      value={productFormData.accessDays ?? ""}
                      onChange={(e) => {
                        const days = parseInt(e.target.value, 10);
                        setProductFormData((prev) => ({
                          ...prev,
                          accessDays:
                            e.target.value === "" || !Number.isFinite(days)
                              ? null
                              : Math.min(Math.max(days, 1), 3650),
                        }));
                      }}
                      className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                      placeholder="예: 7 (비우면 영구 이용)"
                    />
                    <p className="mt-1 text-xs text-[#7A685A]">
                      구매 승인일부터 이 기간만 쓸 수 있습니다. 기간 중 다시
                      구매하면 남은 기간 뒤로 이어서 늘어납니다.
                    </p>
                  </div>
                )}

                <div className="mt-4 rounded-lg border border-[#E8D8CB] bg-white p-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-[#3B3028]">
                    <input
                      type="checkbox"
                      checked={productFormData.sale.enabled}
                      onChange={(e) =>
                        updateSale(
                          e.target.checked
                            ? {
                                enabled: true,
                                startsAt:
                                  productFormData.sale.startsAt ||
                                  defaultSaleStart(),
                                endsAt:
                                  productFormData.sale.endsAt ||
                                  defaultSaleEnd(),
                              }
                            : { enabled: false },
                        )
                      }
                    />
                    기간 세일
                  </label>
                  <p className="mt-1 text-xs text-[#7A685A]">
                    기간 동안 상점에 정가를 줄 긋고 세일가로 보여 주며, 그 사이
                    들어온 구매 신청은 세일가로 판매 기록됩니다. 기간이 끝나면
                    저절로 정가로 돌아갑니다. 시각은 한국 시간입니다.
                  </p>
                  {productFormData.sale.enabled && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {!isThumbnailProduct &&
                        productFormData.litePrice !== null && (
                          <div>
                            <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                              LITE 세일가 (원)
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={productFormData.sale.litePrice ?? ""}
                              onChange={(e) =>
                                updateSale({
                                  litePrice:
                                    e.target.value === ""
                                      ? null
                                      : parseInt(e.target.value, 10) || 0,
                                })
                              }
                              className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                              placeholder="비우면 정가"
                            />
                          </div>
                        )}
                      <div>
                        <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                          PRO 세일가 (원)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={productFormData.sale.proPrice ?? ""}
                          onChange={(e) =>
                            updateSale({
                              proPrice:
                                e.target.value === ""
                                  ? null
                                  : parseInt(e.target.value, 10) || 0,
                            })
                          }
                          className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                          placeholder="비우면 정가"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                          세일 시작
                        </label>
                        <input
                          type="datetime-local"
                          value={productFormData.sale.startsAt}
                          onChange={(e) =>
                            updateSale({ startsAt: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                          세일 종료 (이 시각 전까지)
                        </label>
                        <input
                          type="datetime-local"
                          value={productFormData.sale.endsAt}
                          onChange={(e) =>
                            updateSale({ endsAt: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-[#6E5A4D] mb-1">
                          세일 문구
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={productFormData.sale.label}
                          onChange={(e) =>
                            updateSale({ label: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-[#DCC7B7] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#E6AD82]/35 focus:border-[#D7925C]"
                          placeholder="예: 신작 특가"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {!isThumbnailProduct ? (
                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {(
                      Object.keys(optionLabels) as Array<keyof PlanOptions>
                    ).map((optionKey) => (
                      <button
                        key={optionKey}
                        type="button"
                        onClick={() => handleTemplateOptionToggle(optionKey)}
                        className={`px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          productFormData.templateOptions[optionKey]
                            ? "bg-[#D2905A] text-white hover:bg-[#C98147]"
                            : "bg-[#F5ECE5] text-[#6D594D] hover:bg-[#EEDFD3]"
                        }`}
                      >
                        {optionLabels[optionKey]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 rounded-lg border border-[#E7D7C9] bg-[#FAF2EA] p-3 text-xs leading-5 text-[#7A685A]">
                    썸네일은 PRO 플랜으로만 제공되며 시간표 전용 기능(아티스트,
                    메모, 다중 스케줄, 게릴라, 오프라인 메모)은 저장되지
                    않습니다.
                  </div>
                )}
              </section>
            </div>

            <div className="border-t border-[#E8D8CB] bg-[#F8EFE7] px-5 py-4 sm:px-8">
              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={handleOpenShopPreview}
                  className="hidden lg:inline-flex px-4 py-2 rounded-lg border border-[#D79A67] bg-[#E8B185] text-[#2D2D2D] hover:bg-[#DFA173] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={!previewTemplate}
                >
                  새 창 미리보기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.history.length > 1) {
                      router.back();
                    } else {
                      router.push(returnPath);
                    }
                  }}
                  className="px-4 py-2 rounded-lg border border-[#DFCEBF] bg-[#F5ECE5] text-[#5F4F44] hover:bg-[#EDE0D3] transition-colors"
                  disabled={productLoading}
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#D88A4A] text-white hover:bg-[#C97A3A] transition-colors disabled:opacity-50"
                  disabled={productLoading}
                >
                  {productLoading
                    ? "처리 중..."
                    : hasProduct(template)
                      ? "상품 수정"
                      : "상품 등록"}
                </button>
              </div>
            </div>
          </form>

          <aside className="hidden lg:block">
            <div className="sticky top-6 space-y-3">
              <div className="rounded-xl border border-[#E8D8CB] bg-[#FFF9F3] px-4 py-3">
                <h3 className="text-sm font-semibold text-[#3B3028]">
                  상세페이지 실시간 미리보기
                </h3>
                <p className="text-xs text-[#7A685A] mt-1">
                  왼쪽 입력값이 오른쪽 상세페이지에 즉시 반영됩니다.
                </p>
              </div>
              {previewTemplate && (
                <TemplateDetailContent
                  template={previewTemplate}
                  showTransferNotice
                  purchaseSection={
                    <div className="text-center">
                      <button
                        type="button"
                        disabled
                        className="w-full bg-primary text-white py-3 rounded-lg font-semibold opacity-70 cursor-not-allowed"
                      >
                        구매 신청하기
                      </button>
                      <p className="text-sm text-dark-gray/60 mt-3">
                        편집 화면에서는 구매가 진행되지 않습니다.
                      </p>
                    </div>
                  }
                />
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function AdminTemplateProductEditorPage() {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <div className="p-8 text-center text-gray-500">
            상품 정보를 불러오는 중...
          </div>
        }
      >
        <TemplateProductEditorContent />
      </Suspense>
    </ProtectedRoute>
  );
}

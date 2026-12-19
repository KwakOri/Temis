"use client";

import { getStudioTimetableWeekdayOrder } from "@/utils/template-studio/timetable-day-order";
import { Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import type {
  StudioInputDefinition,
  StudioRuntimeValues,
  StudioTemplateDocument,
  StudioTimetableDayId,
  StudioTimetableRuntimeEntry,
} from "@/types/template-studio";
import {
  getStudioRuntimeInputValue,
  setStudioRuntimeInputValue,
  type StudioRuntimeContext,
} from "@/utils/template-studio/input-values";
import { getStudioRuntimeProfileImageCropTarget } from "@/utils/template-studio/runtime-image-crop";
import { convertStudioRuntimeImageFileToPngBlob } from "@/utils/template-studio/runtime-image-blob";
import { MAX_RUNTIME_IMAGE_SOURCE_BYTES } from "@/utils/template-studio/runtime-image-storage-constants";
import {
  buildStudioRuntimeImageContextKey,
  deleteStudioRuntimeImage,
  getStudioRuntimeImage,
  putStudioRuntimeImage,
  StudioRuntimeImageQuotaError,
  type StudioRuntimeImageContext,
} from "@/services/browser/templateStudioRuntimeImageStorage";
import {
  getStudioRuntimeGlobalInputGroups,
  getStudioRuntimeOnOffOptionValues,
} from "@/utils/template-studio/runtime-global-input-groups";
import { getStudioRuntimeVisibleDayInputs } from "@/utils/template-studio/runtime-day-input-visibility";
import {
  getStudioRuntimeImageContext,
  replaceStudioRuntimeImageObjectUrl,
  resolveStudioRuntimeImageContext,
  setStudioRuntimeImageValue,
} from "@/utils/template-studio/runtime-image-context";
import { getStudioRuntimeInputMultiline } from "@/utils/template-studio/runtime-input-presentation";
import { getStudioSelectOptionAssets } from "@/utils/template-studio/select-option-assets";
import { isStudioTimetableStatusAvailable } from "@/utils/template-studio/timetable-capabilities";
import {
  findStudioArtistProfileTextInput,
  findStudioWeeklyMemoInput,
  isStudioProfileBlockImageInput,
  STUDIO_ARTIST_PROFILE_TEXT_PLACEHOLDER,
  STUDIO_WEEKLY_MEMO_PLACEHOLDER,
} from "@/utils/template-studio/preset-inputs";
import {
  getLocalizedStudioAddEntryDisabledReason,
  getLocalizedStudioPresetDefaultText,
  formatStudioRuntimeWeekStartDate,
  getStudioRuntimeCopy,
  getStudioRuntimeDayLabel,
  type StudioRuntimeLocale,
} from "@/utils/template-studio/runtime-i18n";
import {
  getStudioRuntimeWeekStartDate,
  shiftStudioRuntimeWeek,
} from "@/utils/template-studio/runtime-week";
import {
  addStudioTimetableEntry,
  getStudioTimetableAddEntryDisabledReason,
  getStudioTimetableEntriesForDay,
  removeStudioTimetableEntry,
  setStudioTimetableDayBaseStatus,
  setStudioTimetableEntryField,
  setStudioTimetableEntryGuerrilla,
  setStudioTimetableEntryStatus,
  setStudioTimetableOfflineMemo,
  type StudioTimetableEditableEntryField,
} from "@/utils/template-studio/timetable-runtime";
import { StudioRuntimeDayCard } from "./composition/studio-runtime-day-card";
import { StudioRuntimeEntryCard } from "./composition/studio-runtime-entry-card";
import { StudioRuntimeFormTabs } from "./composition/studio-runtime-form-tabs";
import { StudioRuntimeGlobalInputCard } from "./composition/studio-runtime-global-input-card";
import { StudioRuntimeSectionTitle } from "./composition/studio-runtime-section-title";
import { StudioRuntimeWeekSelector } from "./composition/studio-runtime-week-selector";
import { StudioRuntimeActionButton } from "./ui/studio-runtime-action-button";
import { StudioRuntimeCard } from "./ui/studio-runtime-card";
import { StudioRuntimeEmptyState } from "./ui/studio-runtime-empty-state";
import { StudioRuntimeField } from "./ui/studio-runtime-field";
import { StudioRuntimeIconPicker } from "./ui/studio-runtime-icon-picker";
import { StudioRuntimeImageCropModal } from "./ui/studio-runtime-image-crop-modal";
import { StudioRuntimeTimePicker } from "./ui/studio-runtime-time-picker";
import { StudioRuntimeToggle } from "./ui/studio-runtime-toggle";
import { StudioTeamControls } from "../studio-team-controls";

interface TemplateStudioRuntimeFormProps {
  document: StudioTemplateDocument;
  runtimeValues: StudioRuntimeValues;
  setRuntimeValues: React.Dispatch<React.SetStateAction<StudioRuntimeValues>>;
  onReset: () => void;
  onSaveImage?: () => void;
  isSavingImage?: boolean;
  onSaveValues?: () => void;
  isSavingValues?: boolean;
  locale?: StudioRuntimeLocale;
  /**
   * When both are set, uploaded images are stored in this browser's
   * IndexedDB (scoped to templateId+storageOwnerId) instead of the
   * in-memory-only Data URL behavior used by the admin preview. See
   * docs/template-system-integration/12-user-runtime-browser-image-storage.md.
   */
  templateId?: string | null;
  storageOwnerId?: string | null;
}

type RuntimeInputGroups = Record<
  "global" | "day" | "entry",
  StudioInputDefinition[]
>;

interface PendingRuntimeImageCrop {
  imageSrc: string;
  targetHeight: number;
  targetWidth: number;
  onApply: (croppedImageBlob: Blob) => void;
  onCancel: () => void;
}

const buildLocalImageStateKey = (
  inputId: string,
  context: StudioRuntimeImageContext,
): string => `${inputId}:${buildStudioRuntimeImageContextKey(context)}`;

const createEntryId = (dayId: StudioTimetableDayId, entryCount: number) => {
  const suffix =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : `${Date.now().toString(36)}-${entryCount + 1}`;

  return `${dayId}-entry-${suffix}`;
};

const RuntimeImageUploadAction = ({
  label,
  removeLabel,
  inline = false,
  onFileSelect,
  onRemove,
}: {
  label: string;
  removeLabel?: string;
  inline?: boolean;
  onFileSelect: (file: File) => void;
  onRemove?: () => void;
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className={cn("grid gap-1", inline && "shrink-0")}>
      <div
        className={cn(
          onRemove ? "grid grid-cols-2 gap-2" : "flex justify-end",
          inline && "min-w-0",
        )}
      >
        <StudioRuntimeActionButton
          fullWidth={!inline}
          size="compact"
          variant="secondary"
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={14} />
          {label}
        </StudioRuntimeActionButton>
        {onRemove && removeLabel ? (
          <StudioRuntimeActionButton
            fullWidth={!inline}
            size="compact"
            variant="secondary"
            onClick={onRemove}
          >
            <Trash2 size={14} />
            {removeLabel}
          </StudioRuntimeActionButton>
        ) : null}
      </div>
      <input
        ref={inputRef}
        accept="image/*"
        className="hidden"
        type="file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) return;
          onFileSelect(file);
        }}
      />
    </div>
  );
};

const getDayStatus = (
  document: StudioTemplateDocument,
  entries: StudioTimetableRuntimeEntry[],
) => {
  const timetable = document.domains?.timetable;
  const firstStatusId =
    entries[0]?.statusId ?? timetable?.defaultEntryStatusId ?? "online";
  const firstBaseStatus = timetable?.statuses[firstStatusId]?.baseStatus;
  const offline =
    firstBaseStatus === "offline" ||
    firstStatusId === "offline" ||
    firstStatusId === "offlineMemo";
  const statusId = entries.length > 1 && !offline ? "multi" : firstStatusId;
  const baseStatus =
    timetable?.statuses[statusId]?.baseStatus ??
    (offline ? "offline" : "online");

  return {
    statusId,
    online: baseStatus === "online",
    memoEnabled: statusId === "offlineMemo",
    multi: entries.length > 1 && baseStatus === "online",
  };
};

export function TemplateStudioRuntimeForm({
  document,
  runtimeValues,
  setRuntimeValues,
  onReset,
  onSaveImage,
  isSavingImage = false,
  onSaveValues,
  isSavingValues = false,
  locale = "en",
  templateId = null,
  storageOwnerId = null,
}: TemplateStudioRuntimeFormProps) {
  const [pendingImageCrop, setPendingImageCrop] =
    useState<PendingRuntimeImageCrop | null>(null);
  const canUseLocalImageStorage = Boolean(templateId && storageOwnerId);
  const localImageObjectUrlsRef = useRef<Map<string, string>>(new Map());

  const imageRequestsRef = useRef<Map<string, symbol>>(new Map());
  const mountedRef = useRef(true);
  const latestImageStateRef = useRef({
    document,
    runtimeValues,
    templateId,
    storageOwnerId,
  });
  latestImageStateRef.current = {
    document,
    runtimeValues,
    templateId,
    storageOwnerId,
  };

  const setLocalImageObjectUrl = (stateKey: string, nextUrl: string | null) =>
    replaceStudioRuntimeImageObjectUrl(
      localImageObjectUrlsRef.current,
      stateKey,
      nextUrl,
    );

  const beginImageRequest = (
    inputId: string,
    context: StudioRuntimeImageContext,
  ) => {
    const stateKey = buildLocalImageStateKey(inputId, context);
    const request = Symbol();
    imageRequestsRef.current.set(stateKey, request);
    return () => {
      const latest = latestImageStateRef.current;
      return (
        mountedRef.current &&
        imageRequestsRef.current.get(stateKey) === request &&
        latest.document === document &&
        latest.templateId === templateId &&
        latest.storageOwnerId === storageOwnerId &&
        resolveStudioRuntimeImageContext(
          document,
          latest.runtimeValues,
          context,
        ) !== null
      );
    };
  };

  const applyRuntimeImage = (
    inputId: string,
    context: StudioRuntimeImageContext,
    blob: Blob,
    isCurrent: () => boolean,
  ) => {
    if (!isCurrent()) return;
    const objectUrl = URL.createObjectURL(blob);
    setLocalImageObjectUrl(
      buildLocalImageStateKey(inputId, context),
      objectUrl,
    );
    setRuntimeValues((currentValues) =>
      isCurrent()
        ? setStudioRuntimeImageValue(
            document,
            currentValues,
            inputId,
            objectUrl,
            context,
          )
        : currentValues,
    );
  };

  useEffect(() => {
    mountedRef.current = true;
    const urls = localImageObjectUrlsRef.current;
    const requests = imageRequestsRef.current;
    return () => {
      mountedRef.current = false;
      requests.clear();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const timetable = document.domains?.timetable;
  const days = useMemo(
    () =>
      timetable
        ? getStudioTimetableWeekdayOrder(
            timetable.dayIds
              .map((dayId) => timetable.days[dayId])
              .filter(Boolean),
          )
        : [],
    [timetable],
  );
  const inputGroups = useMemo<RuntimeInputGroups>(() => {
    const groups: RuntimeInputGroups = {
      global: [],
      day: [],
      entry: [],
    };

    Object.values(document.inputs).forEach((input) => {
      groups[input.scope].push(input);
    });

    return groups;
  }, [document.inputs]);
  const globalInputGroups = useMemo(
    () => getStudioRuntimeGlobalInputGroups(document),
    [document],
  );
  const canUseOfflineMemo = isStudioTimetableStatusAvailable(
    timetable,
    "offlineMemo",
  );
  const copy = getStudioRuntimeCopy(locale);
  const artistInputId = useMemo(
    () => findStudioArtistProfileTextInput(document)?.id ?? null,
    [document],
  );
  const weeklyMemoInputId = useMemo(
    () => findStudioWeeklyMemoInput(document)?.id ?? null,
    [document],
  );
  const weekStartDate = getStudioRuntimeWeekStartDate(document, runtimeValues);
  const weekLabel = formatStudioRuntimeWeekStartDate({
    startDate: weekStartDate,
    fallback: copy.weekNotSet,
  });

  // Rehydrate any images the user already saved for this template in this
  // browser. The server never returns image values (see
  // runtime-image-strip.ts), so this is the only source for them.
  useEffect(() => {
    if (!canUseLocalImageStorage || !templateId || !storageOwnerId) return;
    let cancelled = false;

    const imageInputs = Object.values(document.inputs).filter(
      (input): input is StudioInputDefinition & { type: "image" } =>
        input.type === "image",
    );

    const contexts: Array<{
      input: StudioInputDefinition;
      context: StudioRuntimeContext;
    }> = [];

    imageInputs.forEach((input) => {
      if (input.scope === "global") {
        contexts.push({ input, context: {} });
      } else if (input.scope === "day") {
        days.forEach((day) =>
          contexts.push({ input, context: { dayId: day.id } }),
        );
      } else {
        days.forEach((day) => {
          const entries = getStudioTimetableEntriesForDay(
            document,
            runtimeValues,
            day.id,
          );
          entries.forEach((_entry, entryIndex) => {
            contexts.push({ input, context: { dayId: day.id, entryIndex } });
          });
        });
      }
    });

    const requests = contexts.map(({ input, context }) => {
      const imageContext = getStudioRuntimeImageContext(
        document,
        runtimeValues,
        context,
      );
      return {
        input,
        imageContext,
        isCurrent: imageContext
          ? beginImageRequest(input.id, imageContext)
          : () => false,
      };
    });

    void (async () => {
      for (const { input, imageContext, isCurrent } of requests) {
        if (!imageContext || cancelled || !isCurrent()) continue;

        try {
          const record = await getStudioRuntimeImage({
            userId: storageOwnerId,
            templateId,
            inputId: input.id,
            context: imageContext,
          });
          if (cancelled || !record || !isCurrent()) continue;
          applyRuntimeImage(input.id, imageContext, record.blob, isCurrent);
        } catch (error) {
          console.error("Failed to restore a local runtime image", error);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // Re-hydrate when the template/document identity or the signed-in user
    // changes; runtimeValues itself is intentionally excluded to avoid
    // re-running on every keystroke/edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canUseLocalImageStorage, templateId, storageOwnerId, document]);

  const updateInputValue = (
    input: StudioInputDefinition,
    value: string,
    context: StudioRuntimeContext = {},
  ) => {
    if (input.type === "image") {
      const imageContext = getStudioRuntimeImageContext(
        document,
        runtimeValues,
        context,
      );
      if (!imageContext) return;
      imageRequestsRef.current.delete(
        buildLocalImageStateKey(input.id, imageContext),
      );
      setRuntimeValues((currentValues) =>
        setStudioRuntimeImageValue(
          document,
          currentValues,
          input.id,
          value,
          imageContext,
        ),
      );
      return;
    }
    setRuntimeValues((currentValues) =>
      setStudioRuntimeInputValue(
        document,
        currentValues,
        input.id,
        value,
        context,
      ),
    );
  };

  const persistLocalRuntimeImage = async (
    input: StudioInputDefinition,
    imageContext: StudioRuntimeImageContext,
    blob: Blob,
    isCurrent: () => boolean,
  ) => {
    if (!isCurrent()) return;
    if (!canUseLocalImageStorage || !templateId || !storageOwnerId) {
      applyRuntimeImage(input.id, imageContext, blob, isCurrent);
      return;
    }

    try {
      const record = await putStudioRuntimeImage(
        {
          userId: storageOwnerId,
          templateId,
          inputId: input.id,
          context: imageContext,
        },
        blob,
      );
      applyRuntimeImage(input.id, imageContext, record.blob, isCurrent);
    } catch (error) {
      if (!isCurrent()) return;
      const message =
        error instanceof StudioRuntimeImageQuotaError
          ? copy.imageQuotaExceeded
          : copy.imageStorageFailed;
      console.error("Failed to store a runtime image locally", error);
      window.alert(message);
    }
  };

  const removeRuntimeImage = async (
    input: StudioInputDefinition,
    context: StudioRuntimeContext = {},
  ) => {
    if (input.type !== "image") return;
    const imageContext = getStudioRuntimeImageContext(
      document,
      runtimeValues,
      context,
    );
    if (!imageContext) return;
    // Removing an image also cancels conversion/cropping/rehydration for it.
    beginImageRequest(input.id, imageContext);
    setLocalImageObjectUrl(
      buildLocalImageStateKey(input.id, imageContext),
      null,
    );
    setRuntimeValues((currentValues) =>
      setStudioRuntimeImageValue(
        document,
        currentValues,
        input.id,
        "",
        imageContext,
      ),
    );

    if (!canUseLocalImageStorage || !templateId || !storageOwnerId) return;

    try {
      await deleteStudioRuntimeImage({
        userId: storageOwnerId,
        templateId,
        inputId: input.id,
        context: imageContext,
      });
    } catch (error) {
      console.error("Failed to delete a local runtime image", error);
      window.alert(copy.imageRemovalFailed);
    }
  };

  const uploadRuntimeImage = (
    input: StudioInputDefinition,
    file: File,
    context: StudioRuntimeContext = {},
  ) => {
    if (input.type !== "image") return;

    if (file.size > MAX_RUNTIME_IMAGE_SOURCE_BYTES) {
      window.alert(copy.imageTooLarge);
      return;
    }

    const imageContext = getStudioRuntimeImageContext(
      document,
      runtimeValues,
      context,
    );
    if (!imageContext) return;
    const isCurrent = beginImageRequest(input.id, imageContext);
    const cropTarget = getStudioRuntimeProfileImageCropTarget(
      document,
      input.id,
    );

    if (!cropTarget) {
      // No crop UI for this input, but the source is still normalized to a
      // static PNG Blob — never stored as the raw source File/Data URL.
      void convertStudioRuntimeImageFileToPngBlob(file)
        .then((blob) => {
          if (!isCurrent()) return;
          if (blob.size > MAX_RUNTIME_IMAGE_SOURCE_BYTES) {
            window.alert(copy.imageTooLarge);
            return;
          }
          return persistLocalRuntimeImage(input, imageContext, blob, isCurrent);
        })
        .catch((error) => {
          if (!isCurrent()) return;
          console.error(
            "Template Studio runtime image conversion failed",
            error,
          );
          window.alert(copy.cropFailed);
        });
      return;
    }

    const sourceObjectUrl = URL.createObjectURL(file);
    setPendingImageCrop({
      imageSrc: sourceObjectUrl,
      targetHeight: cropTarget.height,
      targetWidth: cropTarget.width,
      onApply: (croppedImageBlob) => {
        URL.revokeObjectURL(sourceObjectUrl);
        void persistLocalRuntimeImage(
          input,
          imageContext,
          croppedImageBlob,
          isCurrent,
        );
      },
      onCancel: () => URL.revokeObjectURL(sourceObjectUrl),
    });
  };

  const addEntry = (
    dayId: StudioTimetableDayId,
    entries: StudioTimetableRuntimeEntry[],
  ) => {
    if (
      getStudioTimetableAddEntryDisabledReason(
        document,
        runtimeValues,
        dayId,
      ) !== null
    ) {
      return;
    }

    const nextEntryId = createEntryId(dayId, entries.length);
    setRuntimeValues((currentValues) =>
      addStudioTimetableEntry(document, currentValues, dayId, nextEntryId),
    );
  };

  const removeEntry = (dayId: StudioTimetableDayId, entryIndex: number) => {
    const imageContext = getStudioRuntimeImageContext(document, runtimeValues, {
      dayId,
      entryIndex,
    });
    if (!imageContext) return;
    Object.values(document.inputs)
      .filter((input) => input.type === "image" && input.scope === "entry")
      .forEach((input) => {
        const stateKey = buildLocalImageStateKey(input.id, imageContext);
        imageRequestsRef.current.delete(stateKey);
        setLocalImageObjectUrl(stateKey, null);
        if (canUseLocalImageStorage && templateId && storageOwnerId) {
          void deleteStudioRuntimeImage({
            userId: storageOwnerId,
            templateId,
            inputId: input.id,
            context: imageContext,
          }).catch((error) =>
            console.error("Failed to delete a local runtime image", error),
          );
        }
      });

    setRuntimeValues((currentValues) => {
      const resolved = resolveStudioRuntimeImageContext(
        document,
        currentValues,
        imageContext,
      );
      return resolved?.entryIndex === undefined
        ? currentValues
        : removeStudioTimetableEntry(
            document,
            currentValues,
            dayId,
            resolved.entryIndex,
          );
    });
  };

  const updateDayBaseStatus = (
    dayId: StudioTimetableDayId,
    online: boolean,
  ) => {
    setRuntimeValues((currentValues) =>
      setStudioTimetableDayBaseStatus(
        document,
        currentValues,
        dayId,
        online ? "online" : "offline",
      ),
    );
  };

  const toggleOfflineMemo = (dayId: StudioTimetableDayId, enabled: boolean) => {
    if (!canUseOfflineMemo) return;

    setRuntimeValues((currentValues) =>
      setStudioTimetableEntryStatus(
        document,
        currentValues,
        dayId,
        0,
        enabled ? "offlineMemo" : "offline",
      ),
    );
  };

  const updateEntryField = (
    dayId: StudioTimetableDayId,
    entryIndex: number,
    field: StudioTimetableEditableEntryField,
    value: string,
  ) => {
    setRuntimeValues((currentValues) =>
      setStudioTimetableEntryField(
        document,
        currentValues,
        dayId,
        entryIndex,
        field,
        value,
      ),
    );
  };

  const updateEntryGuerrilla = (
    dayId: StudioTimetableDayId,
    entryIndex: number,
    isGuerrilla: boolean,
  ) => {
    setRuntimeValues((currentValues) =>
      setStudioTimetableEntryGuerrilla(
        document,
        currentValues,
        dayId,
        entryIndex,
        isGuerrilla,
      ),
    );
  };

  const updateOfflineMemo = (dayId: StudioTimetableDayId, value: string) => {
    setRuntimeValues((currentValues) =>
      setStudioTimetableOfflineMemo(currentValues, dayId, value),
    );
  };

  const shiftWeek = (weekDelta: number) => {
    setRuntimeValues((currentValues) =>
      shiftStudioRuntimeWeek(document, currentValues, weekDelta),
    );
  };

  const renderInput = (
    input: StudioInputDefinition,
    context: StudioRuntimeContext = {},
    options: {
      hideLabel?: boolean;
      imageUploadOnly?: boolean;
      inline?: boolean;
      allowImageRemoval?: boolean;
    } = {},
  ) => {
    const value = getStudioRuntimeInputValue(input, runtimeValues, context);
    const key = [
      input.id,
      context.dayId ?? "global",
      context.entryIndex ?? "none",
    ].join(":");

    if (input.type === "text") {
      const isArtistInput = input.id === artistInputId;
      const isWeeklyMemoInput = input.id === weeklyMemoInputId;
      const displayValue =
        isArtistInput || isWeeklyMemoInput
          ? getLocalizedStudioPresetDefaultText(copy, value)
          : value;
      const presetPlaceholder = isArtistInput
        ? copy.artistPlaceholder
        : isWeeklyMemoInput
          ? copy.weeklyMemoPlaceholder
          : input.placeholder;
      const isPresetPlaceholder =
        (isArtistInput &&
          input.placeholder === STUDIO_ARTIST_PROFILE_TEXT_PLACEHOLDER) ||
        (isWeeklyMemoInput &&
          input.placeholder === STUDIO_WEEKLY_MEMO_PLACEHOLDER);
      const placeholder = isPresetPlaceholder
        ? presetPlaceholder
        : (input.placeholder ?? presetPlaceholder);

      const isMultiline = isArtistInput
        ? getStudioRuntimeInputMultiline(document, runtimeValues, input)
        : Boolean(input.multiline);

      if (isMultiline) {
        return (
          <StudioRuntimeField
            control="textarea"
            hideLabel={options.hideLabel}
            key={key}
            label={input.label}
            placeholder={placeholder}
            rows={input.minRows ?? 4}
            value={displayValue}
            onValueChange={(nextValue) =>
              updateInputValue(input, nextValue, context)
            }
          />
        );
      }

      return (
        <StudioRuntimeField
          control="input"
          hideLabel={options.hideLabel}
          key={key}
          label={input.label}
          placeholder={placeholder}
          value={displayValue}
          onValueChange={(nextValue) =>
            updateInputValue(input, nextValue, context)
          }
        />
      );
    }

    if (input.type === "image") {
      if (options.imageUploadOnly) {
        const hasRuntimeImage =
          value.trim().length > 0 && value !== input.defaultUrl;
        return (
          <RuntimeImageUploadAction
            key={key}
            inline={options.inline}
            label={
              options.allowImageRemoval && hasRuntimeImage
                ? copy.changeImage
                : copy.upload
            }
            onFileSelect={(file) => uploadRuntimeImage(input, file, context)}
            onRemove={
              options.allowImageRemoval && hasRuntimeImage
                ? () => void removeRuntimeImage(input, context)
                : undefined
            }
            removeLabel={
              options.allowImageRemoval && hasRuntimeImage
                ? copy.removeImage
                : undefined
            }
          />
        );
      }

      return (
        <div className="grid gap-2" key={key}>
          <StudioRuntimeField
            control="input"
            hideLabel={options.hideLabel}
            label={input.label}
            placeholder={input.placeholder}
            value={value}
            onValueChange={(nextValue) =>
              updateInputValue(input, nextValue, context)
            }
          />
          <RuntimeImageUploadAction
            label={copy.upload}
            onFileSelect={(file) => uploadRuntimeImage(input, file, context)}
          />
        </div>
      );
    }

    const optionAssets = getStudioSelectOptionAssets(document, input.id);
    if (optionAssets)
      return (
        <StudioRuntimeIconPicker
          hideLabel={options.hideLabel}
          key={key}
          label={input.label}
          options={input.options.map((option) => ({
            value: option.value,
            label: option.label,
            src: optionAssets[option.value]?.src,
          }))}
          value={value}
          onValueChange={(nextValue) =>
            updateInputValue(input, nextValue, context)
          }
        />
      );

    return (
      <StudioRuntimeField
        control="select"
        hideLabel={options.hideLabel}
        key={key}
        label={input.label}
        options={input.options}
        value={value}
        onValueChange={(nextValue) =>
          updateInputValue(input, nextValue, context)
        }
      />
    );
  };

  const renderGlobalInputCards = () =>
    globalInputGroups.map((group) => {
      const toggleInput = group.toggleInput;
      const onOffValues = toggleInput
        ? getStudioRuntimeOnOffOptionValues(toggleInput)
        : null;
      const toggleValue = toggleInput
        ? getStudioRuntimeInputValue(toggleInput, runtimeValues)
        : null;
      const enabled =
        toggleInput && onOffValues
          ? toggleValue === onOffValues.onValue
          : undefined;
      const hideContentLabels = group.contentInputs.length === 1;
      const inlineImageInput =
        !toggleInput &&
        group.contentInputs.length === 1 &&
        group.contentInputs[0]?.type === "image";
      const inlineImageContent = inlineImageInput
        ? renderInput(
            group.contentInputs[0],
            {},
            {
              imageUploadOnly: true,
              inline: true,
              allowImageRemoval: isStudioProfileBlockImageInput(
                group.contentInputs[0],
              ),
            },
          )
        : undefined;

      return (
        <StudioRuntimeGlobalInputCard
          enabled={enabled}
          inlineContent={inlineImageContent}
          key={group.id}
          label={group.label}
          toggleAriaLabel={toggleInput?.label}
          onEnabledChange={
            toggleInput && onOffValues
              ? (nextEnabled) =>
                  updateInputValue(
                    toggleInput,
                    nextEnabled ? onOffValues.onValue : onOffValues.offValue,
                  )
              : undefined
          }
        >
          {inlineImageInput
            ? null
            : group.contentInputs.map((input) =>
                renderInput(
                  input,
                  {},
                  {
                    hideLabel: hideContentLabels,
                    imageUploadOnly: input.type === "image",
                    allowImageRemoval: isStudioProfileBlockImageInput(input),
                  },
                ),
              )}
        </StudioRuntimeGlobalInputCard>
      );
    });

  const renderInputGroup = (
    title: string,
    inputs: StudioInputDefinition[],
    context: StudioRuntimeContext = {},
    options: { hideInputLabels?: boolean } = {},
  ) => {
    if (inputs.length === 0) return null;

    // 아이콘 고르기 하나만 있는 묶음은 「요일 설정」 대신 그 입력 이름을 제목으로 쓴다.
    const onlyInput = inputs.length === 1 ? inputs[0] : null;
    const heading =
      onlyInput?.type === "select" &&
      getStudioSelectOptionAssets(document, onlyInput.id)
        ? onlyInput.label
        : title;

    return (
      <StudioRuntimeCard className="grid gap-[7px]">
        <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--runtime-fg-muted)]">
          {heading}
        </h3>
        <div className="grid gap-[7px]">
          {inputs.map((input) =>
            renderInput(input, context, {
              hideLabel: options.hideInputLabels,
            }),
          )}
        </div>
      </StudioRuntimeCard>
    );
  };

  const renderEntryCard = (
    dayId: StudioTimetableDayId,
    entry: StudioTimetableRuntimeEntry,
    entryIndex: number,
    entryCount: number,
  ) => {
    const context: StudioRuntimeContext = { dayId, entryIndex };
    const day = timetable?.days[dayId];
    const dayLabel = getStudioRuntimeDayLabel({
      locale,
      dayId,
      width: "long",
      fallback: day?.label ?? dayId,
    });
    const mainTitleFirst =
      document.domains?.timetable?.entryTitleOrder === "mainFirst";
    const mainTitleField = (
      <StudioRuntimeField
        control="textarea"
        hideLabel
        label={copy.mainTitle}
        placeholder={"메인타이틀\n적는 곳"}
        rows={3}
        value={entry.mainTitle ?? ""}
        onValueChange={(value) =>
          updateEntryField(dayId, entryIndex, "mainTitle", value)
        }
      />
    );
    const guerrillaAriaLabel = `${dayLabel} ${copy.guerrilla}${
      entryCount > 1 ? ` ${entryIndex + 1}` : ""
    }`;

    return (
      <StudioRuntimeEntryCard
        entryLabel={copy.entry}
        index={entryIndex}
        key={entry.id}
        removable={entryCount > 1}
        removeLabel={copy.removeEntry(entryIndex + 1)}
        showIndex={entryCount > 1}
        onRemove={() => removeEntry(dayId, entryIndex)}
      >
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_7.75rem] items-end gap-[7px]">
          <StudioRuntimeTimePicker
            disabled={Boolean(entry.isGuerrilla)}
            hideLabel
            hourLabel={copy.hour}
            label={copy.time}
            minuteLabel={copy.minute}
            value={entry.time || "09:00"}
            onValueChange={(value) =>
              updateEntryField(dayId, entryIndex, "time", value)
            }
          />
          <StudioRuntimeToggle
            ariaLabel={guerrillaAriaLabel}
            checked={Boolean(entry.isGuerrilla)}
            className="h-10 w-[7.75rem] justify-end gap-2"
            label={
              <span className="whitespace-nowrap text-[11px]">
                {copy.guerrilla}
              </span>
            }
            title={`${copy.guerrilla} ${entry.isGuerrilla ? "ON" : "OFF"}`}
            onCheckedChange={(isGuerrilla) =>
              updateEntryGuerrilla(dayId, entryIndex, isGuerrilla)
            }
          />
        </div>
        {mainTitleFirst ? mainTitleField : null}
        <StudioRuntimeField
          control="input"
          hideLabel
          label={copy.subTitle}
          placeholder="서브타이틀 적는 곳"
          value={entry.subTitle ?? ""}
          onValueChange={(value) =>
            updateEntryField(dayId, entryIndex, "subTitle", value)
          }
        />
        {mainTitleFirst ? null : mainTitleField}
        {inputGroups.entry.map((input) =>
          renderInput(input, context, { hideLabel: true }),
        )}
      </StudioRuntimeEntryCard>
    );
  };

  if (document.domains?.timetable?.team)
    return (
      <aside
        className="flex h-[60vh] min-h-[320px] w-full shrink-0 flex-col border-t border-[var(--runtime-border)] bg-[var(--runtime-form-bg)] p-4 text-[var(--runtime-fg)] md:h-full md:w-[380px] md:border-l md:border-t-0"
        data-testid="template-studio-team-runtime-form"
        style={
          {
            "--field-border": "var(--runtime-border)",
            "--field": "var(--runtime-input-bg)",
            "--fg": "var(--runtime-fg)",
            "--fg2": "var(--runtime-fg)",
            "--border": "var(--runtime-border)",
          } as React.CSSProperties
        }
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          <label className="mb-3 grid gap-1 text-xs">
            {copy.week}
            <input
              aria-label="팀 주 시작일"
              type="date"
              className="h-9 rounded-md border border-[var(--runtime-border)] bg-[var(--runtime-input-bg)] px-2"
              value={runtimeValues.timetable.weekStartDate ?? ""}
              onChange={(event) => {
                const weekStartDate = event.target.value;
                if (weekStartDate)
                  setRuntimeValues((current) => ({
                    ...current,
                    timetable: { ...current.timetable, weekStartDate },
                  }));
              }}
            />
          </label>
          <StudioTeamControls
            document={document}
            preview={runtimeValues.team}
            definitionEditable={false}
            onDefinitionChange={() => {}}
            onPreviewChange={(team) =>
              setRuntimeValues((current) => ({ ...current, team }))
            }
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--runtime-border)] pt-3">
          <button
            type="button"
            title="Reset"
            aria-label="Reset"
            onClick={onReset}
          >
            <RotateCcw size={16} />
          </button>
          {onSaveValues && (
            <button
              type="button"
              className="rounded-md border border-[var(--runtime-border)] px-3 py-2 text-xs"
              disabled={isSavingValues}
              onClick={onSaveValues}
            >
              {isSavingValues ? copy.saving : copy.save}
            </button>
          )}
          <button
            type="button"
            className="rounded-md border border-[var(--runtime-border)] px-3 py-2 text-xs"
            disabled={!onSaveImage || isSavingImage}
            onClick={onSaveImage}
          >
            {isSavingImage ? copy.savingImage : copy.saveImage}
          </button>
        </div>
      </aside>
    );

  return (
    <>
      <aside
        className="flex h-[60vh] min-h-[320px] w-full shrink-0 flex-col border-t border-[var(--runtime-border)] bg-[var(--runtime-form-bg)] text-[var(--runtime-fg)] md:h-full md:w-[380px] md:border-l md:border-t-0"
        data-testid="template-studio-runtime-form"
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <StudioRuntimeFormTabs
            ariaLabel={copy.formSections}
            tabs={[{ id: "basic", label: copy.basic }]}
            value="basic"
            onValueChange={() => undefined}
          />

          <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--runtime-form-bg)] p-4">
            <div className="grid gap-4">
              <StudioRuntimeSectionTitle title={copy.formTitle} />
              <StudioRuntimeWeekSelector
                disabled={!weekStartDate}
                label={copy.week}
                nextLabel={copy.nextWeek}
                previousLabel={copy.previousWeek}
                value={weekLabel}
                onNext={() => shiftWeek(1)}
                onPrevious={() => shiftWeek(-1)}
              />
              {renderGlobalInputCards()}
              {globalInputGroups.length === 0 ? (
                <StudioRuntimeEmptyState compact>
                  {copy.noGlobalInputs}
                </StudioRuntimeEmptyState>
              ) : null}

              <StudioRuntimeSectionTitle title={copy.weeklyTimetable} />

              {days.length === 0 ? (
                <StudioRuntimeEmptyState>
                  {copy.noTimetableDays}
                </StudioRuntimeEmptyState>
              ) : (
                // 요일 칸끼리는 20px 띄운다.
                <div className="grid gap-5">
                  {days.map((day) => {
                    const entries = getStudioTimetableEntriesForDay(
                      document,
                      runtimeValues,
                      day.id,
                    );
                    const status = getDayStatus(document, entries);
                    const addEntryDisabledReason =
                      getStudioTimetableAddEntryDisabledReason(
                        document,
                        runtimeValues,
                        day.id,
                      );
                    const localizedAddEntryDisabledReason =
                      getLocalizedStudioAddEntryDisabledReason(
                        copy,
                        addEntryDisabledReason,
                      );
                    const shortDayLabel = getStudioRuntimeDayLabel({
                      locale,
                      dayId: day.id,
                      width: "short",
                      fallback: day.shortLabel ?? day.label,
                    });
                    const longDayLabel = getStudioRuntimeDayLabel({
                      locale,
                      dayId: day.id,
                      width: "long",
                      fallback: day.label,
                    });

                    return (
                      <StudioRuntimeDayCard
                        dayId={day.id}
                        key={day.id}
                        label={shortDayLabel}
                        memoAvailable={canUseOfflineMemo && entries.length > 0}
                        memoDescription={copy.memoDescription}
                        memoEnabled={status.memoEnabled}
                        memoLabel={copy.memo}
                        memoToggleTitle={copy.toggleOfflineMemo}
                        memoUnavailableTitle={copy.offlineMemoUnavailable}
                        multi={status.multi}
                        multiLabel={copy.multi}
                        online={status.online}
                        onlineAriaLabel={`${longDayLabel} ${copy.online}`}
                        settings={renderInputGroup(
                          copy.daySettings,
                          getStudioRuntimeVisibleDayInputs(
                            document,
                            runtimeValues,
                            day.id,
                            inputGroups.day,
                          ),
                          {
                            dayId: day.id,
                          },
                          { hideInputLabels: true },
                        )}
                        offlineContent={
                          <StudioRuntimeField
                            control="textarea"
                            hideLabel
                            label={copy.offlineMemo}
                            placeholder={copy.offlineMemoPlaceholder}
                            rows={4}
                            value={
                              runtimeValues.timetable.offlineMemoByDay?.[
                                day.id
                              ] ?? ""
                            }
                            onValueChange={(value) =>
                              updateOfflineMemo(day.id, value)
                            }
                          />
                        }
                        onMemoEnabledChange={(enabled) =>
                          toggleOfflineMemo(day.id, enabled)
                        }
                        onOnlineChange={(online) =>
                          updateDayBaseStatus(day.id, online)
                        }
                      >
                        {entries.length === 0 ? (
                          <StudioRuntimeEmptyState compact>
                            {copy.noEntries}
                          </StudioRuntimeEmptyState>
                        ) : (
                          entries.map((entry, entryIndex) =>
                            renderEntryCard(
                              day.id,
                              entry,
                              entryIndex,
                              entries.length,
                            ),
                          )
                        )}

                        {addEntryDisabledReason === null ? (
                          <StudioRuntimeActionButton
                            fullWidth
                            aria-label={copy.addEntryTo(longDayLabel)}
                            size="compact"
                            title={copy.addEntryTo(longDayLabel)}
                            variant="primary"
                            onClick={() => addEntry(day.id, entries)}
                          >
                            <Plus size={16} />
                            {copy.addEntry}
                          </StudioRuntimeActionButton>
                        ) : null}
                      </StudioRuntimeDayCard>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-[var(--runtime-border)] bg-[var(--runtime-form-bg)] p-4">
          <div className="flex gap-2">
            {onSaveValues ? (
              <StudioRuntimeActionButton
                fullWidth
                className="h-12 rounded-md text-base font-bold"
                disabled={isSavingValues}
                variant="primary"
                onClick={onSaveValues}
              >
                {isSavingValues ? copy.saving : copy.save}
              </StudioRuntimeActionButton>
            ) : null}
            <StudioRuntimeActionButton
              fullWidth
              className="h-12 rounded-md text-base font-bold"
              disabled={!onSaveImage || isSavingImage}
              variant={onSaveValues ? "secondary" : undefined}
              onClick={onSaveImage}
            >
              {isSavingImage ? copy.savingImage : copy.saveImage}
            </StudioRuntimeActionButton>
            <StudioRuntimeActionButton
              className="h-12 shrink-0 rounded-md px-4 text-base font-bold"
              variant="ghost"
              onClick={onReset}
            >
              <RotateCcw size={18} />
            </StudioRuntimeActionButton>
          </div>
        </div>
      </aside>
      {pendingImageCrop ? (
        <StudioRuntimeImageCropModal
          imageSrc={pendingImageCrop.imageSrc}
          locale={locale}
          targetHeight={pendingImageCrop.targetHeight}
          targetWidth={pendingImageCrop.targetWidth}
          onCancel={() => {
            pendingImageCrop.onCancel();
            setPendingImageCrop(null);
          }}
          onApply={(croppedImageBlob) => {
            pendingImageCrop.onApply(croppedImageBlob);
            setPendingImageCrop(null);
          }}
        />
      ) : null}
    </>
  );
}

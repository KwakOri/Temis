import type { StudioTimetableGraphNode } from "@/types/studio-timetable-graph";
import type {
  StudioInputDefinition,
  StudioRuntimeValues,
  StudioTemplateDocument,
  StudioTimetableDayId,
} from "@/types/template-studio";
import { getStudioTimetableDayComponent } from "@/utils/template-studio/component-sets";
import { resolveStudioTimetableDayVariantStatus } from "@/utils/template-studio/entry-groups";
import { resolveStudioTimetableComponentVariant } from "@/utils/template-studio/timetable-runtime";

const collectSubtreeInputIds = (
  document: StudioTemplateDocument,
  nodeId: string,
  inputIds: Set<string>,
  visited: Set<string> = new Set(),
) => {
  if (visited.has(nodeId)) return;
  visited.add(nodeId);

  const node = document.graph.nodes[nodeId] as
    | StudioTimetableGraphNode
    | undefined;
  if (!node) return;

  const binding = node.binding;
  if (binding && "inputId" in binding && binding.inputId) {
    inputIds.add(binding.inputId);
  }
  Object.values(node.assetSlots ?? {}).forEach((slot) => {
    if (slot.inputId) inputIds.add(slot.inputId);
  });
  if (node.variantSet?.inputId) inputIds.add(node.variantSet.inputId);
  Object.values(node.variantSet?.rootByValue ?? {}).forEach((rootId) => {
    if (rootId) collectSubtreeInputIds(document, rootId, inputIds, visited);
  });
  (node.childIds ?? []).forEach((childId) =>
    collectSubtreeInputIds(document, childId, inputIds, visited),
  );
};

/**
 * 요일 칸 디자인이 다른 상태(예: 온라인)에서만 쓰는 요일 입력은 지금 상태(예: 오프라인)에서 숨긴다.
 * 요일 칸 바깥에서 쓰이는 입력은 그대로 보인다.
 */
export const getStudioRuntimeVisibleDayInputs = (
  document: StudioTemplateDocument,
  values: StudioRuntimeValues,
  dayId: StudioTimetableDayId,
  inputs: StudioInputDefinition[],
): StudioInputDefinition[] => {
  const component = getStudioTimetableDayComponent(document, dayId);
  if (!component) return inputs;

  const resolution = resolveStudioTimetableComponentVariant(
    document,
    component,
    resolveStudioTimetableDayVariantStatus(document, values, dayId),
  );
  if (!resolution) return inputs;

  const currentInputIds = new Set<string>();
  collectSubtreeInputIds(
    document,
    resolution.variant.rootNodeId,
    currentInputIds,
  );

  const otherVariantInputIds = new Set<string>();
  Object.values(component.variants).forEach((variant) => {
    if (variant.rootNodeId === resolution.variant.rootNodeId) return;
    collectSubtreeInputIds(document, variant.rootNodeId, otherVariantInputIds);
  });

  return inputs.filter(
    (input) =>
      currentInputIds.has(input.id) || !otherVariantInputIds.has(input.id),
  );
};

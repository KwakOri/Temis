import type {
  StudioAsset,
  StudioInputId,
  StudioTemplateDocument,
} from "@/types/template-studio";

/**
 * 선택 입력의 옵션마다 연결된 그림을 찾는다.
 *
 * 그림은 입력이 아니라 그 입력을 쓰는 노드(`selectAsset` 연결)에 적혀 있다.
 * 같은 입력을 쓰는 노드가 여럿이면 앞에서 찾은 그림을 쓴다. 그림이 하나도
 * 연결되지 않은 입력이면 null을 준다. 사용자 화면은 이때 글자 선택을 그대로 쓴다.
 */
export const getStudioSelectOptionAssets = (
  document: StudioTemplateDocument,
  inputId: StudioInputId,
): Record<string, StudioAsset> | null => {
  const input = document.inputs[inputId];
  if (!input || input.type !== "select") return null;

  const assets: Record<string, StudioAsset> = {};
  Object.values(document.graph.nodes).forEach((node) => {
    const binding = node.binding;
    if (binding?.kind !== "selectAsset" || binding.inputId !== inputId) return;
    input.options.forEach((option) => {
      if (assets[option.value]) return;
      const assetId = binding.assetByOption[option.value];
      const asset = assetId ? document.assets[assetId] : undefined;
      if (asset?.src) assets[option.value] = asset;
    });
  });

  return Object.keys(assets).length > 0 ? assets : null;
};

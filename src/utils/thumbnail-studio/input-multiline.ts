import type {
  StudioInputDefinition,
  StudioTemplateDocument,
} from "@/types/template-studio";
import { getStudioTextWrapMode } from "@/utils/template-studio/text-wrap";

/**
 * Thumbnail 텍스트 입력을 여러 줄 입력칸(textarea)으로 보여줄지 정한다.
 *
 * 입력의 `multiline` 체크와 별개로, 이 입력을 받는 Auto Text(`flexibleText`)의
 * 줄바꿈 모드가 `preserve`이면 여러 줄로 본다. 렌더는 개행을 보존하는데 입력칸이
 * 한 줄이면 Enter로 개행을 넣을 방법이 없다.
 */
export const isThumbnailStudioInputMultiline = (
  document: StudioTemplateDocument,
  input: StudioInputDefinition,
): boolean => {
  if (input.type !== "text") return false;
  if (input.multiline) return true;

  return Object.values(document.graph.nodes).some((node) => {
    if (node.type !== "flexibleText") return false;
    const binding = node.binding;
    if (binding?.kind !== "inputText" || binding.inputId !== input.id)
      return false;
    const style = node.styleId ? document.styles[node.styleId] : undefined;
    return getStudioTextWrapMode(style) === "preserve";
  });
};

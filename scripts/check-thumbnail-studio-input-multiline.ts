import assert from "node:assert/strict";

import type {
  StudioGraphNode,
  StudioTemplateDocument,
} from "../src/types/template-studio";
import { createThumbnailStudioDocument } from "../src/utils/thumbnail-studio/document-factory";
import { isThumbnailStudioInputMultiline } from "../src/utils/thumbnail-studio/input-multiline";

const makeTextNode = (
  id: string,
  type: "text" | "flexibleText",
  inputId: string,
  styleId?: string,
): StudioGraphNode => ({
  id,
  type,
  label: id,
  parentId: null,
  childIds: [],
  styleId,
  binding: { kind: "inputText", inputId },
});

const document = createThumbnailStudioDocument() as StudioTemplateDocument;
document.inputs = {
  preserved: {
    id: "preserved",
    type: "text",
    scope: "global",
    label: "Preserved",
  },
  single: { id: "single", type: "text", scope: "global", label: "Single" },
  defaulted: {
    id: "defaulted",
    type: "text",
    scope: "global",
    label: "Default mode",
  },
  plain: {
    id: "plain",
    type: "text",
    scope: "global",
    label: "Plain text node",
  },
  flagged: {
    id: "flagged",
    type: "text",
    scope: "global",
    label: "Flagged",
    multiline: true,
  },
  unbound: { id: "unbound", type: "text", scope: "global", label: "Unbound" },
};
document.styles = {
  ...document.styles,
  preserveStyle: { textWrapMode: "preserve" },
  singleStyle: { textWrapMode: "single" },
};
document.graph.nodes = {
  ...document.graph.nodes,
  preservedNode: makeTextNode(
    "preservedNode",
    "flexibleText",
    "preserved",
    "preserveStyle",
  ),
  singleNode: makeTextNode(
    "singleNode",
    "flexibleText",
    "single",
    "singleStyle",
  ),
  defaultNode: makeTextNode("defaultNode", "flexibleText", "defaulted"),
  plainNode: makeTextNode("plainNode", "text", "plain", "preserveStyle"),
};

const check = (inputId: string) =>
  isThumbnailStudioInputMultiline(document, document.inputs[inputId]);

assert.equal(check("preserved"), true, "Preserve Auto Text → textarea");
assert.equal(check("defaulted"), true, "기본값(preserve) Auto Text → textarea");
assert.equal(check("single"), false, "Single line Auto Text → input");
assert.equal(check("plain"), false, "고정 text 노드는 줄바꿈 모드 대상 아님");
assert.equal(check("flagged"), true, "입력의 multiline 체크는 그대로 존중");
assert.equal(check("unbound"), false, "연결 없는 입력 → input");

console.log("thumbnail studio input multiline checks passed");

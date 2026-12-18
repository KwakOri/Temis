import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { TemplateStudioRuntimeForm } from "../src/app/(root)/template-studio/_components/runtime/template-studio-runtime-form";
import { createStudioInitialRuntimeValues } from "../src/utils/template-studio/input-values";
import { createSampleStudioDocument } from "../src/utils/template-studio/sample-document";
import { getStudioSelectOptionAssets } from "../src/utils/template-studio/select-option-assets";

// 요일마다 아이콘을 고르는 선택 입력. 옵션별 그림은 그 입력을 쓰는 노드에 적힌다.
const document = createSampleStudioDocument();
const parentId = document.graph.rootNodeIds[0];
assert.ok(parentId);

document.assets.asset_icon_game = {
  id: "asset_icon_game",
  label: "game",
  src: "https://example.test/game.svg",
};
document.assets.asset_icon_mic = {
  id: "asset_icon_mic",
  label: "mic",
  src: "https://example.test/mic.svg",
};
document.inputs.input_day_icon = {
  id: "input_day_icon",
  type: "select",
  scope: "day",
  label: "아이콘",
  defaultValue: "game",
  options: [
    { value: "game", label: "게임" },
    { value: "mic", label: "노래" },
    { value: "none", label: "없음" },
  ],
};
// 글자 드롭다운으로 남아야 하는 선택 입력(그림 연결 없음).
document.inputs.input_plain_select = {
  id: "input_plain_select",
  type: "select",
  scope: "day",
  label: "글자 선택",
  defaultValue: "a",
  options: [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
  ],
};

assert.equal(
  getStudioSelectOptionAssets(document, "input_day_icon"),
  null,
  "An input with no image consumer has no option assets.",
);

document.graph.nodes.node_day_icon = {
  id: "node_day_icon",
  type: "image",
  label: "아이콘",
  parentId,
  childIds: [],
  binding: {
    kind: "selectAsset",
    inputId: "input_day_icon",
    assetByOption: { game: "asset_icon_game", mic: null, none: null },
  },
};
// 같은 입력을 쓰는 두 번째 노드가 빈 옵션을 채운다.
document.graph.nodes.node_day_icon_2 = {
  id: "node_day_icon_2",
  type: "image",
  label: "아이콘 2",
  parentId,
  childIds: [],
  binding: {
    kind: "selectAsset",
    inputId: "input_day_icon",
    assetByOption: { game: null, mic: "asset_icon_mic", none: null },
  },
};

const optionAssets = getStudioSelectOptionAssets(document, "input_day_icon");
assert.deepEqual(
  Object.fromEntries(
    Object.entries(optionAssets ?? {}).map(([value, asset]) => [
      value,
      asset.id,
    ]),
  ),
  { game: "asset_icon_game", mic: "asset_icon_mic" },
);
assert.equal(getStudioSelectOptionAssets(document, "input_plain_select"), null);
assert.equal(getStudioSelectOptionAssets(document, "missing"), null);

const markup = renderToStaticMarkup(
  <TemplateStudioRuntimeForm
    document={document}
    locale="ko"
    runtimeValues={createStudioInitialRuntimeValues(document)}
    setRuntimeValues={() => undefined}
    onReset={() => undefined}
  />,
);

const dayCount = document.domains?.timetable?.dayIds.length ?? 0;
assert.ok(dayCount > 0);
assert.equal(
  markup.split('role="radiogroup"').length - 1,
  dayCount,
  "Each day gets its own icon picker.",
);
assert.equal(
  markup.split('src="https://example.test/game.svg"').length - 1,
  dayCount,
);
assert.match(markup, /aria-checked="true"[^>]*title="게임"/);
assert.match(markup, />없음</, "Options without an image still show their label.");
assert.match(
  markup,
  /<option value="a"[^>]*>A<\/option>/,
  "Selects without images stay a dropdown.",
);

console.log("Studio runtime icon picker checks passed.");

/**
 * 이벤트 페이지에서 로그인 없이 써 볼 수 있게 열어 둔 썸네일 템플릿.
 * 여기 있는 id만 /event/thumbnail/[templateId] 와 runtime API의 비로그인 접근이 허용된다.
 */
export interface EventFreeThumbnail {
  templateId: string;
  title: string;
  description: string;
  previewUrl: string;
}

export const EVENT_FREE_THUMBNAILS: readonly EventFreeThumbnail[] = [
  {
    templateId: "b6523e8a-a263-4c5c-96c0-7f3b6d4bd3a7",
    title: "크리스마스 썸네일 A",
    description: "로그인 없이 내 이미지를 넣어 크리스마스 썸네일을 만들고 PNG로 받아 보세요.",
    previewUrl:
      "https://cloudflare.temis.kr/template-studio/b6523e8a-a263-4c5c-96c0-7f3b6d4bd3a7/previews/revision-2-dac939202de23cc4046a6fef5dbf6456579da6198b82c39295041349fac2671b.png",
  },
  {
    templateId: "cc22e259-5c54-48db-923b-4731610ae701",
    title: "크리스마스 썸네일 B",
    description: "로그인 없이 내 이미지와 문구를 넣어 크리스마스 썸네일을 만들고 PNG로 받아 보세요.",
    previewUrl:
      "https://cloudflare.temis.kr/template-studio/dev/cc22e259-5c54-48db-923b-4731610ae701/previews/revision-2-c398ccae6084ee7a957e1ff4af573a36b4fb04fe6deb6c9c3dafd23b6ba6aacc.png",
  },
];

export const isEventFreeThumbnail = (templateId: string): boolean =>
  EVENT_FREE_THUMBNAILS.some((item) => item.templateId === templateId);

/** 비로그인 사용자의 브라우저 로컬(IndexedDB) 이미지 저장소 소유자 id. */
export const EVENT_GUEST_STORAGE_OWNER_ID = "event-guest";

/**
 * 메일 HTML에 사용자 입력(이름 등)을 넣기 전 이스케이프한다.
 * 회원가입 이름에 태그·링크를 넣어 우리 도메인 메일로 피싱 문구를 보내는 것을 막는다.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

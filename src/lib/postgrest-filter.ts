/**
 * PostgREST `.or()` 문자열 필터에 사용자 입력을 넣을 때 쓰는 도우미.
 * `.or()`는 `열.연산자.값,열.연산자.값` 문자열을 그대로 해석하므로,
 * 검색어에 `,` `(` `)` `.` 등이 섞이면 다른 열 조건(예: password)을 끼워 넣을 수 있다.
 */

/**
 * ilike 검색용 패턴. 필터 구분 문자(, ( ) " \ * %)와 LIKE 와일드카드(_)를 공백으로 바꾼다.
 * @returns `%검색어%` 또는 빈 검색어면 null
 */
export function toSafeIlikePattern(search?: string | null): string | null {
  const cleaned = (search ?? "")
    .replace(/[,()"\\*%_:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return cleaned ? `%${cleaned}%` : null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

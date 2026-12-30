-- 한달 일정(monthly) 템플릿 종류 허용.
--
-- 기존 timetable·thumbnail·legacy 행의 조건은 그대로 두고 'monthly'만 더한다.
-- 기존 행은 모두 새 조건을 만족하므로 데이터 변경은 없다.
-- publish_template_studio_document()는 문서 metadata.kind와 저장된 종류가
-- 같은지만 보므로 고치지 않는다.

ALTER TABLE public.templates
  DROP CONSTRAINT IF EXISTS templates_template_kind_check;

ALTER TABLE public.templates
  ADD CONSTRAINT templates_template_kind_check
  CHECK (
    (
      template_engine = 'studio'
      AND template_kind IN ('timetable', 'thumbnail', 'monthly')
    )
    OR (template_engine = 'legacy' AND template_kind IS NULL)
  );

COMMENT ON COLUMN public.templates.template_kind IS
  'Studio document domain: timetable, thumbnail or monthly. Legacy templates remain null.';

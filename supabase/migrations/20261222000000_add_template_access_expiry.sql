-- 기간제 이용 권한.
-- template_access.expires_at: NULL이면 지금처럼 영구 권한, 값이 있으면 그 시각까지만 유효.
-- template_plans.access_days: 상품 플랜의 이용 기간(일). NULL이면 영구.
-- 구매 승인 시 플랜의 access_days로 만료일을 정하고, 아직 유효한 기간제 권한이 있으면
-- 남은 기간 뒤로 이어 붙인다(연장). 기간제는 공개(is_public) 템플릿에만 적용한다.

ALTER TABLE public.template_access
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ NULL;

COMMENT ON COLUMN public.template_access.expires_at
IS 'NULL = permanent grant. Otherwise the grant is usable only while now() < expires_at.';

CREATE INDEX IF NOT EXISTS idx_template_access_expires_at
  ON public.template_access (expires_at)
  WHERE expires_at IS NOT NULL;

ALTER TABLE public.template_plans
  ADD COLUMN IF NOT EXISTS access_days INTEGER NULL;

ALTER TABLE public.template_plans
  DROP CONSTRAINT IF EXISTS template_plans_access_days_check;

ALTER TABLE public.template_plans
  ADD CONSTRAINT template_plans_access_days_check
  CHECK (access_days IS NULL OR (access_days > 0 AND access_days <= 3650));

COMMENT ON COLUMN public.template_plans.access_days
IS 'Access period in days granted on purchase approval. NULL = permanent.';

CREATE OR REPLACE FUNCTION public.has_template_access(
  p_template_id UUID,
  p_user_id UUID DEFAULT auth.uid()
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id BIGINT;
BEGIN
  -- Keep function signature backward-compatible.
  -- p_user_id is retained for compatibility with existing callers/types.
  IF p_user_id IS NOT NULL THEN
    -- no-op
    NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.templates t
    WHERE t.id = p_template_id
      AND t.status = 'published'
  ) THEN
    RETURN false;
  END IF;

  BEGIN
    v_user_id := (current_setting('request.jwt.claims', true)::json ->> 'user_id')::BIGINT;
  EXCEPTION
    WHEN OTHERS THEN
      v_user_id := NULL;
  END;

  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.template_access ta
    WHERE ta.template_id = p_template_id
      AND ta.user_id = v_user_id
      AND (ta.expires_at IS NULL OR ta.expires_at > now())
  ) THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

COMMENT ON FUNCTION public.has_template_access(UUID, UUID)
IS 'Template access check using status=published + unexpired template_access grants.';

CREATE OR REPLACE FUNCTION public.approve_template_purchase_request(
  p_request_id UUID,
  p_admin_id BIGINT,
  p_plan_id UUID DEFAULT NULL
) RETURNS public.template_access
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_request public.template_purchase_requests%ROWTYPE;
  v_access public.template_access%ROWTYPE;
  v_existing public.template_access%ROWTYPE;
  v_plan_id UUID;
  v_access_days INTEGER;
  v_is_public BOOLEAN;
  v_expires_at TIMESTAMPTZ;
BEGIN
  SELECT * INTO v_request
  FROM public.template_purchase_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'purchase request % not found', p_request_id;
  END IF;

  IF p_plan_id IS NOT NULL
     AND v_request.plan_id IS NOT NULL
     AND p_plan_id <> v_request.plan_id THEN
    RAISE EXCEPTION
      'plan % does not match purchase request %''s own plan %',
      p_plan_id, p_request_id, v_request.plan_id;
  END IF;

  v_plan_id := COALESCE(p_plan_id, v_request.plan_id);

  SELECT * INTO v_existing
  FROM public.template_access
  WHERE template_id = v_request.template_id
    AND user_id = v_request.user_id
  FOR UPDATE;

  -- 이미 완료된 요청을 다시 승인해도 기간이 두 번 늘어나지 않게 한다.
  IF v_request.status = 'completed' AND v_existing.id IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  SELECT tp.access_days INTO v_access_days
  FROM public.template_plans tp
  WHERE tp.id = v_plan_id;

  SELECT t.is_public INTO v_is_public
  FROM public.templates t
  WHERE t.id = v_request.template_id;

  IF v_access_days IS NULL OR v_is_public IS NOT TRUE THEN
    v_expires_at := NULL;
  ELSIF v_existing.id IS NOT NULL AND v_existing.expires_at IS NULL THEN
    -- 이미 영구 권한이면 기간제로 낮추지 않는다.
    v_expires_at := NULL;
  ELSE
    v_expires_at :=
      GREATEST(COALESCE(v_existing.expires_at, now()), now())
      + make_interval(days => v_access_days);
  END IF;

  INSERT INTO public.template_access (
    template_id, user_id, access_level, granted_by, template_plan_id, expires_at
  )
  VALUES (
    v_request.template_id,
    v_request.user_id,
    'write',
    p_admin_id,
    v_plan_id,
    v_expires_at
  )
  ON CONFLICT (template_id, user_id) DO UPDATE
    SET access_level = 'write',
        granted_by = EXCLUDED.granted_by,
        granted_at = now(),
        template_plan_id = COALESCE(EXCLUDED.template_plan_id, public.template_access.template_plan_id),
        expires_at = EXCLUDED.expires_at
  RETURNING * INTO v_access;

  UPDATE public.template_purchase_requests
  SET status = 'completed', updated_at = now()
  WHERE id = p_request_id;

  RETURN v_access;
END;
$$;

COMMENT ON FUNCTION public.approve_template_purchase_request(UUID, BIGINT, UUID)
IS 'Grants/extends template_access and marks the purchase request completed in one transaction. Applies template_plans.access_days to public templates (extends an unexpired timed grant; never downgrades a permanent grant).';

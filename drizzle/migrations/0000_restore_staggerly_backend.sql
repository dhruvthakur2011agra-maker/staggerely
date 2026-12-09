-- ===== Roles =====
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE POLICY "Users read own roles, admins read all" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- ===== Settings =====
CREATE TABLE public.user_settings (
  user_id uuid PRIMARY KEY,
  timezone text NOT NULL DEFAULT 'UTC',
  qty_variance integer NOT NULL DEFAULT 30,
  gap_variance integer NOT NULL DEFAULT 40,
  quiet_start integer NOT NULL DEFAULT 1,
  quiet_end integer NOT NULL DEFAULT 6,
  max_retries integer NOT NULL DEFAULT 2,
  auto_sync_hours integer NOT NULL DEFAULT 6,
  default_markup numeric NOT NULL DEFAULT 40
);
GRANT SELECT, INSERT, UPDATE ON public.user_settings TO authenticated;
GRANT ALL ON public.user_settings TO service_role;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own settings read" ON public.user_settings FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Own settings insert" ON public.user_settings FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Own settings update" ON public.user_settings FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ===== Provider panels (admin only) =====
CREATE TABLE public.panels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  api_url text NOT NULL,
  api_format text NOT NULL DEFAULT 'standard',
  api_key_ciphertext text NOT NULL,
  key_last4 text NOT NULL DEFAULT '',
  balance numeric,
  currency text,
  status text NOT NULL DEFAULT 'new',
  last_error text,
  last_synced_at timestamptz,
  service_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- The encrypted key column is never readable through the signed-in API, even by admins.
GRANT SELECT (id, user_id, name, api_url, api_format, key_last4, balance, currency, status, last_error, last_synced_at, service_count, created_at) ON public.panels TO authenticated;
GRANT DELETE ON public.panels TO authenticated;
GRANT ALL ON public.panels TO service_role;
ALTER TABLE public.panels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read panels" ON public.panels FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete panels" ON public.panels FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.panel_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  panel_id uuid NOT NULL REFERENCES public.panels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  service_id text NOT NULL,
  name text NOT NULL,
  category text NOT NULL DEFAULT '',
  type text,
  rate numeric NOT NULL DEFAULT 0,
  min_qty integer NOT NULL DEFAULT 0,
  max_qty integer NOT NULL DEFAULT 0,
  refill boolean NOT NULL DEFAULT false,
  cancel boolean NOT NULL DEFAULT false,
  sell_rate numeric,
  visible boolean NOT NULL DEFAULT false,
  platform text,
  customer_name text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (panel_id, service_id)
);
CREATE INDEX panel_services_panel_cat_idx ON public.panel_services (panel_id, category, service_id);
CREATE INDEX panel_services_visible_idx ON public.panel_services (visible) WHERE visible;
GRANT SELECT ON public.panel_services TO authenticated;
GRANT ALL ON public.panel_services TO service_role;
ALTER TABLE public.panel_services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read panel services" ON public.panel_services FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- ===== Retail-only customer catalog =====
CREATE TABLE public.customer_services (
  id uuid PRIMARY KEY REFERENCES public.panel_services(id) ON DELETE CASCADE,
  name text NOT NULL,
  platform text NOT NULL,
  sell_rate numeric NOT NULL,
  min_qty integer NOT NULL,
  max_qty integer NOT NULL,
  refill boolean NOT NULL DEFAULT false,
  cancel boolean NOT NULL DEFAULT false
);
CREATE INDEX customer_services_platform_idx ON public.customer_services (platform, sell_rate, id);
GRANT SELECT ON public.customer_services TO authenticated;
GRANT ALL ON public.customer_services TO service_role;
ALTER TABLE public.customer_services ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read the retail catalog" ON public.customer_services FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.sync_customer_service()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.visible AND NEW.platform IS NOT NULL AND NEW.sell_rate IS NOT NULL AND NEW.sell_rate > 0 THEN
    INSERT INTO public.customer_services (id, name, platform, sell_rate, min_qty, max_qty, refill, cancel)
    VALUES (NEW.id, COALESCE(NULLIF(btrim(NEW.customer_name), ''), NEW.name), NEW.platform, NEW.sell_rate, NEW.min_qty, NEW.max_qty, NEW.refill, NEW.cancel)
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name, platform = EXCLUDED.platform, sell_rate = EXCLUDED.sell_rate,
      min_qty = EXCLUDED.min_qty, max_qty = EXCLUDED.max_qty, refill = EXCLUDED.refill, cancel = EXCLUDED.cancel;
  ELSE
    DELETE FROM public.customer_services WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.sync_customer_service() FROM public, anon, authenticated;
CREATE TRIGGER panel_services_sync_customer
  AFTER INSERT OR UPDATE ON public.panel_services
  FOR EACH ROW EXECUTE FUNCTION public.sync_customer_service();

-- ===== Tasks, metrics, runs =====
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  link text NOT NULL,
  curve text NOT NULL,
  layers jsonb NOT NULL DEFAULT '[]'::jsonb,
  start_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  source text NOT NULL DEFAULT 'admin',
  price numeric,
  naturalness numeric,
  plan_source text,
  plan_note text,
  plan_revision text NOT NULL DEFAULT gen_random_uuid()::text,
  ai_review jsonb,
  ai_review_revision text,
  ai_reviewed_at timestamptz,
  pause_reason text,
  approved_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tasks_user_created_idx ON public.tasks (user_id, created_at DESC);
CREATE INDEX tasks_status_idx ON public.tasks (status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners and admins read tasks" ON public.tasks FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins insert tasks" ON public.tasks FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update tasks" ON public.tasks FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete tasks" ON public.tasks FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.task_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  metric text NOT NULL,
  panel_id uuid NOT NULL,
  service_id text NOT NULL,
  service_name text,
  sell_rate numeric,
  total integer NOT NULL,
  runs_requested integer NOT NULL,
  min_qty integer NOT NULL,
  max_qty integer NOT NULL,
  qty_variance integer NOT NULL DEFAULT 30,
  gap_variance integer NOT NULL DEFAULT 40,
  lag_minutes integer NOT NULL DEFAULT 0
);
CREATE INDEX task_metrics_task_idx ON public.task_metrics (task_id);
CREATE INDEX task_metrics_panel_idx ON public.task_metrics (panel_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_metrics TO authenticated;
GRANT ALL ON public.task_metrics TO service_role;
ALTER TABLE public.task_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners and admins read task metrics" ON public.task_metrics FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins insert task metrics" ON public.task_metrics FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update task metrics" ON public.task_metrics FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete task metrics" ON public.task_metrics FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  metric_id uuid NOT NULL REFERENCES public.task_metrics(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  seq integer NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  planned_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  sent_at timestamptz,
  panel_order_id text,
  order_status text,
  order_remains integer,
  status_checked_at timestamptz,
  refunded_at timestamptz,
  error text
);
CREATE INDEX runs_task_planned_idx ON public.runs (task_id, planned_at);
CREATE INDEX runs_metric_idx ON public.runs (metric_id);
CREATE INDEX runs_user_idx ON public.runs (user_id);
CREATE INDEX runs_due_idx ON public.runs (planned_at) WHERE status = 'pending';
CREATE INDEX runs_status_idx ON public.runs (status, sent_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.runs TO authenticated;
GRANT ALL ON public.runs TO service_role;
ALTER TABLE public.runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners and admins read runs" ON public.runs FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins insert runs" ON public.runs FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update runs" ON public.runs FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins delete runs" ON public.runs FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- ===== Activity log =====
CREATE TABLE public.activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  task_id uuid,
  run_id uuid,
  level text NOT NULL DEFAULT 'info',
  kind text NOT NULL,
  message text NOT NULL,
  notify boolean NOT NULL DEFAULT false,
  read boolean NOT NULL DEFAULT false,
  detail jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_log_user_created_idx ON public.activity_log (user_id, created_at DESC);
CREATE INDEX activity_log_task_idx ON public.activity_log (task_id, created_at DESC);
GRANT SELECT ON public.activity_log TO authenticated;
GRANT UPDATE (read) ON public.activity_log TO authenticated;
GRANT ALL ON public.activity_log TO service_role;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners and admins read activity" ON public.activity_log FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Owners mark activity read" ON public.activity_log FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ===== Wallets =====
CREATE TABLE public.user_wallets (
  user_id uuid PRIMARY KEY,
  balance numeric(14,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  is_suspended boolean NOT NULL DEFAULT false,
  is_pro boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_wallets TO authenticated;
GRANT ALL ON public.user_wallets TO service_role;
ALTER TABLE public.user_wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners and admins read wallets" ON public.user_wallets FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  amount numeric(14,2) NOT NULL,
  balance_after numeric(14,2) NOT NULL,
  kind text NOT NULL,
  note text,
  task_id uuid,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wallet_transactions_user_created_idx ON public.wallet_transactions (user_id, created_at DESC);
CREATE INDEX wallet_transactions_task_idx ON public.wallet_transactions (task_id);
GRANT SELECT ON public.wallet_transactions TO authenticated;
GRANT ALL ON public.wallet_transactions TO service_role;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners and admins read wallet history" ON public.wallet_transactions FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- The wallet history is append-only, even for the service role.
CREATE OR REPLACE FUNCTION public.wallet_transactions_immutable()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'wallet_transactions is append-only';
END;
$$;
CREATE TRIGGER wallet_transactions_no_change
  BEFORE UPDATE OR DELETE ON public.wallet_transactions
  FOR EACH ROW EXECUTE FUNCTION public.wallet_transactions_immutable();

CREATE OR REPLACE FUNCTION public.wallet_apply(_user_id uuid, _amount numeric, _kind text, _note text, _task_id uuid, _actor_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _delta numeric(14,2) := round(_amount, 2);
  _balance numeric(14,2);
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'user required'; END IF;
  IF _delta IS NULL OR _delta = 0 THEN RAISE EXCEPTION 'amount must not be zero'; END IF;
  INSERT INTO public.user_wallets (user_id) VALUES (_user_id) ON CONFLICT (user_id) DO NOTHING;
  SELECT balance INTO _balance FROM public.user_wallets WHERE user_id = _user_id FOR UPDATE;
  _balance := _balance + _delta;
  IF _balance < 0 THEN RAISE EXCEPTION 'insufficient balance'; END IF;
  UPDATE public.user_wallets SET balance = _balance, updated_at = now() WHERE user_id = _user_id;
  INSERT INTO public.wallet_transactions (user_id, amount, balance_after, kind, note, task_id, actor_id)
  VALUES (_user_id, _delta, _balance, _kind, _note, _task_id, _actor_id);
  RETURN _balance;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.wallet_apply(uuid, numeric, text, text, uuid, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_apply(uuid, numeric, text, text, uuid, uuid) TO service_role;

-- Refund helper: never pay back more than the order cost minus what was already refunded.
CREATE OR REPLACE FUNCTION public.refund_task_unsent(_task_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _task public.tasks%ROWTYPE;
  _due numeric := 0;
  _net_paid numeric;
  _refund numeric(14,2);
BEGIN
  SELECT * INTO _task FROM public.tasks WHERE id = _task_id FOR UPDATE;
  IF NOT FOUND OR _task.source <> 'customer' OR _task.price IS NULL THEN RETURN 0; END IF;

  WITH stamped AS (
    UPDATE public.runs r SET refunded_at = now()
    FROM public.task_metrics m
    WHERE m.id = r.metric_id
      AND r.task_id = _task_id
      AND r.refunded_at IS NULL
      AND r.panel_order_id IS NULL
      AND r.sent_at IS NULL
      AND (r.status IN ('cancelled', 'canceled', 'skipped')
           OR (r.status = 'failed' AND _task.status IN ('cancelled', 'completed')))
    RETURNING r.quantity * COALESCE(m.sell_rate, 0) / 1000 AS amount
  )
  SELECT COALESCE(sum(amount), 0) INTO _due FROM stamped;

  SELECT COALESCE(-sum(amount), 0) INTO _net_paid FROM public.wallet_transactions
  WHERE task_id = _task_id AND kind IN ('order', 'refund');
  _refund := round(LEAST(_due, GREATEST(_net_paid, 0)), 2);
  IF _refund <= 0 THEN RETURN 0; END IF;
  PERFORM public.wallet_apply(_task.user_id, _refund, 'refund', 'Refund for unsent runs: ' || _task.name, _task_id, NULL);
  RETURN _refund;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.refund_task_unsent(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_task_unsent(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.refund_run_remains(_run_id uuid, _remains integer)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _run public.runs%ROWTYPE;
  _task public.tasks%ROWTYPE;
  _rate numeric;
  _qty integer;
  _net_paid numeric;
  _refund numeric(14,2);
BEGIN
  SELECT * INTO _run FROM public.runs WHERE id = _run_id;
  IF NOT FOUND THEN RETURN 0; END IF;
  SELECT * INTO _task FROM public.tasks WHERE id = _run.task_id FOR UPDATE;
  SELECT * INTO _run FROM public.runs WHERE id = _run_id FOR UPDATE;
  IF _run.refunded_at IS NOT NULL OR _run.status <> 'sent' THEN RETURN 0; END IF;
  IF _task.source <> 'customer' OR _task.price IS NULL THEN RETURN 0; END IF;
  _qty := LEAST(GREATEST(COALESCE(_remains, 0), 0), _run.quantity);
  IF _qty <= 0 THEN RETURN 0; END IF;
  SELECT COALESCE(sell_rate, 0) INTO _rate FROM public.task_metrics WHERE id = _run.metric_id;
  UPDATE public.runs SET refunded_at = now() WHERE id = _run_id;
  SELECT COALESCE(-sum(amount), 0) INTO _net_paid FROM public.wallet_transactions
  WHERE task_id = _task.id AND kind IN ('order', 'refund');
  _refund := round(LEAST(_qty * COALESCE(_rate, 0) / 1000, GREATEST(_net_paid, 0)), 2);
  IF _refund <= 0 THEN RETURN 0; END IF;
  PERFORM public.wallet_apply(_task.user_id, _refund, 'refund', 'Refund for undelivered quantity: ' || _task.name, _task.id, NULL);
  RETURN _refund;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.refund_run_remains(uuid, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_run_remains(uuid, integer) TO service_role;

-- ===== Scheduler claim =====
CREATE OR REPLACE FUNCTION public.claim_due_runs(lookahead_seconds integer, max_rows integer)
RETURNS SETOF public.runs
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.runs u
  SET status = 'sending', claimed_at = now(), attempts = u.attempts + 1
  WHERE u.id IN (
    SELECT r.id FROM public.runs r
    JOIN public.tasks t ON t.id = r.task_id
    WHERE r.status = 'pending' AND t.status = 'running'
      AND r.planned_at <= now() + make_interval(secs => GREATEST(lookahead_seconds, 0))
    ORDER BY r.planned_at
    LIMIT LEAST(GREATEST(max_rows, 0), 500)
    FOR UPDATE OF r SKIP LOCKED
  )
  RETURNING u.*;
$$;
REVOKE EXECUTE ON FUNCTION public.claim_due_runs(integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_runs(integer, integer) TO service_role;

-- ===== Admin helpers =====
CREATE OR REPLACE FUNCTION public.admin_set_access(_actor_id uuid, _target_id uuid, _enabled boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _changed integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('staggerly_admin_roles'));
  IF NOT public.has_role(_actor_id, 'admin') THEN RAISE EXCEPTION 'admin access required'; END IF;
  IF NOT _enabled AND _actor_id = _target_id THEN RAISE EXCEPTION 'cannot remove your own admin access'; END IF;
  IF _enabled THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_target_id, 'admin') ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles WHERE user_id = _target_id AND role = 'admin';
  END IF;
  GET DIAGNOSTICS _changed = ROW_COUNT;
  IF _changed = 0 THEN RETURN false; END IF;
  INSERT INTO public.activity_log (user_id, kind, message)
  VALUES (_actor_id, 'admin', CASE WHEN _enabled THEN 'Admin access granted to account ' ELSE 'Admin access removed from account ' END || left(_target_id::text, 8));
  RETURN true;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_access(uuid, uuid, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_access(uuid, uuid, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_apply_service_markup(_user_id uuid, _panel_id uuid, _markup numeric)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count integer;
BEGIN
  IF _markup IS NULL OR _markup < 0 THEN RAISE EXCEPTION 'markup must be non-negative'; END IF;
  UPDATE public.panel_services
  SET sell_rate = round(rate * (1 + _markup / 100), 4), updated_at = updated_at
  WHERE panel_id = _panel_id AND user_id = _user_id AND rate > 0;
  GET DIAGNOSTICS _count = ROW_COUNT;
  RETURN _count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_apply_service_markup(uuid, uuid, numeric) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_apply_service_markup(uuid, uuid, numeric) TO service_role;

-- ===== First sign-up becomes admin =====
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('staggerly_admin_roles'));
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user_role() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created_role
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

-- ===== Copilot chats =====
CREATE TABLE public.copilot_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  title text NOT NULL DEFAULT 'New chat',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX copilot_threads_user_updated_idx ON public.copilot_threads (user_id, updated_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.copilot_threads TO authenticated;
GRANT ALL ON public.copilot_threads TO service_role;
ALTER TABLE public.copilot_threads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own threads read" ON public.copilot_threads FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Own threads insert" ON public.copilot_threads FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Own threads update" ON public.copilot_threads FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Own threads delete" ON public.copilot_threads FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.copilot_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.copilot_threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  parts jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX copilot_messages_thread_created_idx ON public.copilot_messages (thread_id, created_at);
GRANT SELECT, INSERT ON public.copilot_messages TO authenticated;
GRANT ALL ON public.copilot_messages TO service_role;
ALTER TABLE public.copilot_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own messages read" ON public.copilot_messages FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Own messages insert" ON public.copilot_messages FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.copilot_threads t WHERE t.id = thread_id AND t.user_id = auth.uid()));

CREATE TABLE public.currency_rates (currency text PRIMARY KEY, inr_rate numeric NOT NULL, source_date text NOT NULL, fetched_at timestamptz NOT NULL DEFAULT now(), CONSTRAINT currency_positive CHECK (inr_rate > 0));
GRANT SELECT ON public.currency_rates TO authenticated;
GRANT ALL ON public.currency_rates TO service_role;
ALTER TABLE public.currency_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read reference rates" ON public.currency_rates FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE OR REPLACE FUNCTION public.admin_apply_service_markup(_user_id uuid, _panel_id uuid, _markup numeric) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _count integer; _currency text; _rate numeric;
BEGIN
IF _markup IS NULL OR _markup < 0 OR _markup > 1000 THEN RAISE EXCEPTION 'markup must be between 0 and 1000'; END IF;
SELECT upper(currency) INTO _currency FROM public.panels WHERE id=_panel_id;
IF _currency='INR' THEN _rate:=1; ELSE SELECT inr_rate INTO _rate FROM public.currency_rates WHERE currency=_currency; END IF;
IF _rate IS NULL THEN RAISE EXCEPTION 'Currency conversion unavailable; refresh reference rates first'; END IF;
UPDATE public.panel_services SET sell_rate=round(rate * _rate * (1 + _markup / 100), 4), updated_at=updated_at WHERE panel_id=_panel_id AND user_id=_user_id AND rate>0;
GET DIAGNOSTICS _count=ROW_COUNT; RETURN _count;
END; $$;
REVOKE EXECUTE ON FUNCTION public.admin_apply_service_markup(uuid,uuid,numeric) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_apply_service_markup(uuid,uuid,numeric) TO service_role;
CREATE OR REPLACE FUNCTION public.wallet_apply(_user_id uuid, _amount numeric, _kind text, _note text, _task_id uuid DEFAULT NULL, _actor_id uuid DEFAULT NULL)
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
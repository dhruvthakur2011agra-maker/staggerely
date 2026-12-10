import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getReferenceRates } from "@/lib/currency.functions";
import { toInr } from "@/lib/currency";
export function useCurrency() {
  const get = useServerFn(getReferenceRates);
  const query = useQuery({ queryKey: ["reference-rates"], queryFn: () => get(), staleTime: 3600000, retry: false });
  return { ...query, convert: (amount: number, currency: string | null | undefined) => toInr(amount, currency, query.data?.rates ?? []) };
}

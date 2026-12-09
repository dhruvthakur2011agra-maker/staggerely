import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { CustomerPlatformId } from "./platforms";

export type CustomerService = {
  id: string;
  platform: string;
  name: string;
  sell_rate: number;
  min_qty: number;
  max_qty: number;
  refill: boolean;
  cancel: boolean;
};
export function servicesForPlatform(
  services: CustomerService[],
  platform: CustomerPlatformId,
  term = "",
) {
  return services.filter(
    (service) =>
      service.platform === platform &&
      service.name.toLowerCase().includes(term.trim().toLowerCase()),
  );
}
export const customerCatalogOptions = queryOptions({
  queryKey: ["customer-catalog"],
  queryFn: async () => {
    const services: CustomerService[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase
        .from("customer_services")
        .select("id, platform, name, sell_rate, min_qty, max_qty, refill, cancel")
        .order("name")
        .order("id")
        .range(from, from + 999);
      if (error) throw new Error("Unable to load services. Please try again.");
      services.push(
        ...data.map((service) => ({ ...service, sell_rate: Number(service.sell_rate) })),
      );
      if (data.length < 1000) return services;
    }
  },
  staleTime: 15000,
});

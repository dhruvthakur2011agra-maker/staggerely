import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { CUSTOMER_PLATFORM_IDS } from "@/lib/platforms";
import { servicesForPlatform, type CustomerService } from "@/lib/customer-catalog";
const service = (id: string, platform: string, name: string): CustomerService => ({
  id,
  platform,
  name,
  sell_rate: 1.5,
  min_qty: 100,
  max_qty: 10000,
  refill: false,
  cancel: false,
});
describe("curated customer platforms", () => {
  it("shows exactly the requested platforms, with Twitter and X sharing a catalog", () => {
    expect([...CUSTOMER_PLATFORM_IDS]).toEqual([
      "instagram",
      "facebook",
      "youtube",
      "tiktok",
      "x",
      "snapchat",
      "telegram",
      "twitch",
      "discord",
      "spotify",
    ]);
  });
  it("shows only Instagram-assigned services when Instagram is selected", () => {
    const services = [
      service("1", "instagram", "Reel views"),
      service("2", "youtube", "Instagram tutorial views"),
      service("3", "instagram", "Likes"),
    ];
    expect(servicesForPlatform(services, "instagram").map((s) => s.id)).toEqual(["1", "3"]);
  });
  it("keeps service search inside the selected platform", () => {
    expect(
      servicesForPlatform(
        [service("1", "instagram", "Views"), service("2", "youtube", "Views")],
        "instagram",
        " VIEWS ",
      ).map((s) => s.id),
    ).toEqual(["1"]);
  });
});

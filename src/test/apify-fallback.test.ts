import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn(), decrypt: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: mocks.from, rpc: mocks.rpc },
}));
vi.mock("@/lib/crypto.server", () => ({ decryptSecret: mocks.decrypt }));
import { apifyRequest, preflightFor } from "@/lib/apify.server";
const link = "https://www.instagram.com/reel/ABC/";
function query(data: unknown) {
  const builder = Object.assign(Promise.resolve({ data, error: null }), {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
    update: vi.fn(),
  });
  builder.select.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);
  builder.update.mockReturnValue(builder);
  return builder;
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
describe("Apify cannot block delivery", () => {
  it("returns optional disconnected state without any provider call", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    mocks.from.mockReturnValue(query(null));
    await expect(preflightFor("customer", link)).resolves.toMatchObject({
      status: "disconnected",
      snapshot: null,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("reuses a fresh verified snapshot without running an Actor again", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const snapshot = {
      link,
      caption: "A reel",
      creator: "creator",
      thumbnail: null,
      views: 100,
      likes: 5,
      observedAt: new Date().toISOString(),
    };
    mocks.from
      .mockReturnValueOnce(query({ token_ciphertext: "encrypted" }))
      .mockReturnValueOnce(query({ snapshot }));
    await expect(preflightFor("customer", link)).resolves.toMatchObject({
      status: "ready",
      snapshot,
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.decrypt).not.toHaveBeenCalled();
  });
  it("stops repeated failed lookups instead of spending quota again", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    mocks.from
      .mockReturnValueOnce(query({ token_ciphertext: "encrypted" }))
      .mockReturnValueOnce(query({ status: "failed", updated_at: new Date().toISOString() }));
    await expect(preflightFor("customer", link)).resolves.toMatchObject({
      status: "unavailable",
      snapshot: null,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("fails safely if a remixed encryption key no longer decrypts", async () => {
    mocks.from
      .mockReturnValueOnce(query({ token_ciphertext: "encrypted" }))
      .mockReturnValueOnce(query(null))
      .mockReturnValue(query(null));
    mocks.decrypt.mockRejectedValue(new Error("decrypt failed"));
    await expect(preflightFor("customer", link)).resolves.toMatchObject({
      status: "unavailable",
      snapshot: null,
      message: "Apify is unavailable. Your order and delivery can continue normally.",
    });
  });
  it("a concurrent lookup does not start a second paid Actor", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    mocks.from
      .mockReturnValueOnce(query({ token_ciphertext: "encrypted" }))
      .mockReturnValueOnce(query(null));
    mocks.decrypt.mockResolvedValue("unit-test-token");
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    await expect(preflightFor("customer", link)).resolves.toMatchObject({ status: "pending" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("keeps a BYOK token out of URLs and returns safe quota failures", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response("quota", { status: 402 }));
    vi.stubGlobal("fetch", fetch);
    await expect(apifyRequest("unit-test-token", "/users/me")).rejects.toThrow(
      "Normal delivery is unaffected",
    );
    expect(fetch.mock.calls[0]?.[0]).toBe("https://api.apify.com/v2/users/me");
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      headers: { Authorization: "Bearer unit-test-token" },
    });
  });
});

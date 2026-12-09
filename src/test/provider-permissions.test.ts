import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ role: vi.fn(), from: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate: (input: unknown) => unknown = (input) => input;
    const builder = {
      middleware: () => builder,
      inputValidator: (v: typeof validate) => {
        validate = v;
        return builder;
      },
      handler: (h: (input: unknown) => unknown) => (input: { data: unknown; context: unknown }) =>
        h({ ...input, data: validate(input.data) }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { addPanel, testPanel, syncPanel, deletePanel } from "@/lib/panels.functions";
type Invoke = (input: {
  data: unknown;
  context: { userId: string; supabase: { rpc: typeof mocks.role } };
}) => Promise<unknown>;
const context = { userId: "10000000-0000-4000-8000-000000000001", supabase: { rpc: mocks.role } };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.role.mockResolvedValue({ data: false, error: null });
});
describe("provider access is reserved for administrators", () => {
  it.each([
    ["add", addPanel, { name: "Panel", apiUrl: "https://example.com/api/v2", apiKey: "test-key" }],
    ["test", testPanel, { panelId: context.userId }],
    ["sync", syncPanel, { panelId: context.userId }],
    ["delete", deletePanel, { panelId: context.userId }],
  ])("blocks normal customers from provider %s", async (_label, fn, data) => {
    await expect((fn as unknown as Invoke)({ data, context })).rejects.toThrow(
      "Admin access required",
    );
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("fails closed when role verification errors", async () => {
    mocks.role.mockResolvedValue({ data: true, error: { message: "unavailable" } });
    await expect(
      (testPanel as unknown as Invoke)({ data: { panelId: context.userId }, context }),
    ).rejects.toThrow("Admin access required");
    expect(mocks.from).not.toHaveBeenCalled();
  });
});

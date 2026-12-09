import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ role: vi.fn(), from: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate: ((input: unknown) => unknown) | undefined;
    const builder = {
      middleware: () => builder,
      inputValidator: (v: (input: unknown) => unknown) => {
        validate = v;
        return builder;
      },
      handler: (h: (input: unknown) => unknown) => (input: { data: unknown; context: unknown }) =>
        h({ ...input, data: validate ? validate(input.data) : input.data }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
import { addPanel, testPanel, syncPanel, deletePanel } from "@/lib/panels.functions";
import { resolveRun } from "@/lib/tasks.functions";
import { invokeHandler } from "./invoke";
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
    ["resolve run", resolveRun, { runId: context.userId, action: "mark_sent" }],
  ])("blocks normal customers from provider %s", async (_label, fn, data) => {
    await expect(invokeHandler(fn, { data, context })).rejects.toThrow("Admin access required");
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("fails closed when role verification errors", async () => {
    mocks.role.mockResolvedValue({ data: true, error: { message: "unavailable" } });
    await expect(
      invokeHandler(testPanel, { data: { panelId: context.userId }, context }),
    ).rejects.toThrow("Admin access required");
    expect(mocks.from).not.toHaveBeenCalled();
  });
});

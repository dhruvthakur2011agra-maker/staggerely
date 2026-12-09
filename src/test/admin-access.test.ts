import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ role: vi.fn(), privileged: vi.fn(), target: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate: ((input: unknown) => unknown) | undefined;
    const builder = {
      middleware: () => builder,
      inputValidator: (validator: (input: unknown) => unknown) => { validate = validator; return builder; },
      handler: (handler: (input: unknown) => unknown) => (input: { data: unknown; context: unknown }) => handler({ ...input, data: validate ? validate(input.data) : input.data }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.privileged, auth: { admin: { getUserById: mocks.target } } } }));
import { setAdminAccess } from "@/lib/admin.functions";
import { invokeHandler } from "./invoke";
const actor = "10000000-0000-4000-8000-000000000001";
const target = "10000000-0000-4000-8000-000000000002";
const change = (userId = target, enabled = true) => invokeHandler(setAdminAccess, { data: { userId, enabled }, context: { userId: actor, supabase: { rpc: mocks.role } } });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.role.mockResolvedValue({ data: true, error: null });
  mocks.target.mockResolvedValue({ data: { user: { id: target } }, error: null });
  mocks.privileged.mockResolvedValue({ data: true, error: null });
});
describe("admin access management", () => {
  it("allows an existing admin to add another admin", async () => {
    expect(await change()).toEqual({ changed: true });
    expect(mocks.role).toHaveBeenCalledWith("has_role", { _user_id: actor, _role: "admin" });
    expect(mocks.privileged).toHaveBeenCalledWith("admin_set_access", { _actor_id: actor, _target_id: target, _enabled: true });
  });
  it("denies non-admins before privileged work", async () => {
    mocks.role.mockResolvedValue({ data: false, error: null });
    await expect(change()).rejects.toThrow("Admin access required");
    expect(mocks.target).not.toHaveBeenCalled();
    expect(mocks.privileged).not.toHaveBeenCalled();
  });
  it("fails closed when role verification fails", async () => {
    mocks.role.mockResolvedValue({ data: true, error: { message: "failure" } });
    await expect(change()).rejects.toThrow("Admin access required");
    expect(mocks.privileged).not.toHaveBeenCalled();
  });
  it("prevents removing your own administrator access", async () => {
    await expect(change(actor, false)).rejects.toThrow("cannot remove your own");
    expect(mocks.privileged).not.toHaveBeenCalled();
  });
  it("allows removing another administrator without deleting the account", async () => {
    await change(target, false);
    expect(mocks.privileged).toHaveBeenCalledWith("admin_set_access", { _actor_id: actor, _target_id: target, _enabled: false });
  });
  it("requires the target account to exist", async () => {
    mocks.target.mockResolvedValue({ data: { user: null }, error: { message: "missing" } });
    await expect(change()).rejects.toThrow("Account not found");
    expect(mocks.privileged).not.toHaveBeenCalled();
  });
  it("rejects invalid account identifiers", async () => {
    await expect(async () => change("not-an-id")).rejects.toThrow();
    expect(mocks.role).not.toHaveBeenCalled();
  });
  it("reports unchanged access without duplicating a role", async () => {
    mocks.privileged.mockResolvedValue({ data: false, error: null });
    expect(await change()).toEqual({ changed: false });
  });
});

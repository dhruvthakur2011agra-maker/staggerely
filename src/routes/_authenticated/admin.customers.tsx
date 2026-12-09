import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Banknote, Eye, Loader2, Search, ShieldCheck, ShieldMinus, UserPlus, UserRound, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { getAdminCustomers, setAdminAccess } from "@/lib/admin.functions";
import { adminAdjustWallet, adminCustomerDetail, adminSetCustomerFlags } from "@/lib/wallet.functions";
import { ago, fmtTime } from "@/lib/format";
import { fmtMoney } from "@/lib/money";

const DESC = "Every account in one place: wallet balance, spending, orders, suspension, Pro and admin access.";
export const Route = createFileRoute("/_authenticated/admin/customers")({
  head: () => ({ meta: [{ title: "Customers 360 — Staggerly Admin" }, { name: "description", content: DESC }, { property: "og:title", content: "Customers 360 — Staggerly Admin" }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminCustomersPage,
});

type Customer = Awaited<ReturnType<typeof getAdminCustomers>>[number];

function AdminCustomersPage() {
  const getCustomers = useServerFn(getAdminCustomers);
  const { data: customers, isLoading, error } = useQuery({ queryKey: ["admin-customers"], queryFn: () => getCustomers() });
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin-customers"] });
    void qc.invalidateQueries({ queryKey: ["admin-customer"] });
    void qc.invalidateQueries({ queryKey: ["wallet"] });
  };
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("");
  const [access, setAccess] = useState<{ id: string; email: string; enabled: boolean } | null>(null);
  const [funds, setFunds] = useState<Customer | null>(null);
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"add" | "deduct">("add");
  const [note, setNote] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);

  const changeAccess = useServerFn(setAdminAccess);
  const accessMutation = useMutation({
    mutationFn: (t: { id: string; enabled: boolean }) => changeAccess({ data: { userId: t.id, enabled: t.enabled } }),
    onSuccess: (_, t) => {
      toast.success(t.enabled ? "Admin access granted" : "Admin access removed");
      setAccess(null);
      setEmail("");
      refresh();
      void qc.invalidateQueries({ queryKey: ["is-admin"] });
    },
    onError: (e) => toast.error(e.message),
  });
  const adjust = useServerFn(adminAdjustWallet);
  const adjustMutation = useMutation({
    mutationFn: (v: { userId: string; amount: number; note: string }) => adjust({ data: v }),
    onSuccess: (res) => {
      toast.success(`Balance is now ${fmtMoney(res.balance)}`);
      setFunds(null);
      setAmount("");
      setNote("");
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const setFlags = useServerFn(adminSetCustomerFlags);
  const flagMutation = useMutation({
    mutationFn: (v: { userId: string; suspended?: boolean; pro?: boolean }) => setFlags({ data: v }),
    onSuccess: () => {
      toast.success("Account updated");
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const getDetail = useServerFn(adminCustomerDetail);
  const detail = useQuery({ queryKey: ["admin-customer", detailId], queryFn: () => getDetail({ data: { userId: detailId ?? "" } }), enabled: !!detailId });
  const detailCustomer = customers?.find((c) => c.id === detailId);

  function selectByEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const customer = customers?.find((a) => a.email.toLowerCase() === email.trim().toLowerCase());
    if (!customer) return void toast.error("Account not found. Ask them to sign up first.");
    if (customer.roles.includes("admin")) return void toast.info("This account is already an administrator");
    setAccess({ id: customer.id, email: customer.email, enabled: true });
  }
  const filtered = useMemo(() => (customers ?? []).filter((c) => c.email.toLowerCase().includes(query.trim().toLowerCase())), [customers, query]);
  const value = Math.round(Number(amount) * 100) / 100;
  const stats = [
    { icon: Users, label: "Registered accounts", value: String(customers?.length ?? 0) },
    { icon: Wallet, label: "Held in wallets", value: fmtMoney((customers ?? []).reduce((a, c) => a + c.balance, 0)) },
    { icon: Banknote, label: "Spent on orders", value: fmtMoney((customers ?? []).reduce((a, c) => a + c.spent, 0)) },
    { icon: ShieldCheck, label: "Administrators", value: String(customers?.filter((c) => c.roles.includes("admin")).length ?? 0) },
  ];

  return (
    <>
      <PageHeader title="Customers 360" />
      <div className="grid gap-5 p-5 sm:p-8">
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="glass-surface p-5">
              <s.icon className="size-4 text-primary" />
              <p className="num mt-3 truncate text-2xl font-bold">{s.value}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </section>
        <section className="border-y py-5">
          <h2 className="flex items-center gap-2 font-bold"><UserPlus className="size-4 text-primary" />Add administrator</h2>
          <form onSubmit={selectByEmail} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="grid w-full max-w-md gap-2"><Label htmlFor="admin-email">Registered account email</Label><Input id="admin-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" placeholder="name@example.com" /></div>
            <Button type="submit" disabled={isLoading || Boolean(error) || accessMutation.isPending}><UserPlus />Add admin</Button>
          </form>
        </section>
        <div className="relative max-w-sm"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search by email" aria-label="Search customers" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
        {isLoading && <Skeleton className="h-64 rounded-2xl" />}
        {error && <div className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">{error.message}</div>}
        {!isLoading && !error && (
          <div className="glass-surface overflow-hidden">
            <div className="border-b px-5 py-4"><h2 className="font-bold">Accounts</h2></div>
            {!filtered.length ? <p className="p-10 text-center text-sm text-muted-foreground">No accounts match this search.</p> : (
              <div className="divide-y">
                {filtered.map((c) => {
                  const isAdmin = c.roles.includes("admin");
                  return (
                    <div key={c.id} className="grid gap-4 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center" data-testid="customer-row">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><UserRound className="size-4" /></span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{c.email}</p>
                          <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                            <span>Joined {ago(c.createdAt)}</span><span>Last sign-in {ago(c.lastSignInAt)}</span>
                          </p>
                          <p className="mt-1.5 flex flex-wrap gap-1.5">
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${isAdmin ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>{isAdmin ? "Admin" : "Customer"}</span>
                            {c.pro && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">Pro</span>}
                            {c.suspended && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-semibold text-destructive">Suspended</span>}
                            {c.isSelf && <span className="text-[11px] text-muted-foreground">Your account</span>}
                          </p>
                        </div>
                      </div>
                      <dl className="grid grid-cols-3 gap-6 text-xs">
                        <div><dt className="text-muted-foreground">Wallet</dt><dd className="num mt-0.5 text-sm font-semibold">{fmtMoney(c.balance)}</dd></div>
                        <div><dt className="text-muted-foreground">Spent</dt><dd className="num mt-0.5 text-sm">{fmtMoney(c.spent)}</dd></div>
                        <div><dt className="text-muted-foreground">Orders</dt><dd className="num mt-0.5 text-sm">{c.orders}</dd></div>
                      </dl>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 md:col-span-2">
                        <label className="flex items-center gap-2 text-xs"><Switch checked={!c.suspended} disabled={c.isSelf || flagMutation.isPending} onCheckedChange={(v) => flagMutation.mutate({ userId: c.id, suspended: !v })} aria-label={`Active: ${c.email}`} />Active</label>
                        <label className="flex items-center gap-2 text-xs"><Switch checked={c.pro} disabled={flagMutation.isPending} onCheckedChange={(v) => flagMutation.mutate({ userId: c.id, pro: v })} aria-label={`Pro: ${c.email}`} />Pro</label>
                        <Button variant="outline" size="sm" onClick={() => { setFunds(c); setDirection("add"); setAmount(""); setNote(""); }}><Banknote />Adjust funds</Button>
                        <Button variant="outline" size="sm" onClick={() => setDetailId(c.id)}><Eye />View</Button>
                        {isAdmin
                          ? <Button variant="ghost" size="sm" disabled={c.isSelf || accessMutation.isPending} onClick={() => setAccess({ id: c.id, email: c.email, enabled: false })}><ShieldMinus />Remove admin</Button>
                          : <Button variant="ghost" size="sm" disabled={accessMutation.isPending} onClick={() => setAccess({ id: c.id, email: c.email, enabled: true })}><UserPlus />Make admin</Button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog open={funds !== null} onOpenChange={(o) => { if (!o && !adjustMutation.isPending) setFunds(null); }}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <DialogHeader><DialogTitle>Adjust funds</DialogTitle><DialogDescription className="break-words">{funds?.email} · balance {fmtMoney(funds?.balance ?? 0)}</DialogDescription></DialogHeader>
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (funds) adjustMutation.mutate({ userId: funds.id, amount: direction === "add" ? value : -value, note: note.trim() }); }}>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant={direction === "add" ? "default" : "outline"} onClick={() => setDirection("add")}>Add</Button>
              <Button type="button" variant={direction === "deduct" ? "destructive" : "outline"} onClick={() => setDirection("deduct")}>Deduct</Button>
            </div>
            <div className="grid gap-2"><Label htmlFor="adj-amount">Amount (₹)</Label><Input id="adj-amount" type="number" min={0.01} step={0.01} required className="num" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div className="grid gap-2"><Label htmlFor="adj-note">Reason (kept in the wallet history)</Label><Input id="adj-note" required minLength={3} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Bank transfer received" /></div>
            {direction === "deduct" && value > (funds?.balance ?? 0) && <p className="text-xs text-destructive">The balance cannot go below zero.</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={adjustMutation.isPending} onClick={() => setFunds(null)}>Cancel</Button>
              <Button type="submit" disabled={adjustMutation.isPending || !(value > 0) || note.trim().length < 3 || (direction === "deduct" && value > (funds?.balance ?? 0))}>{adjustMutation.isPending ? <Loader2 className="animate-spin" /> : <Banknote />}{direction === "add" ? "Add funds" : "Deduct funds"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Sheet open={detailId !== null} onOpenChange={(o) => { if (!o) setDetailId(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader><SheetTitle className="break-words">{detailCustomer?.email}</SheetTitle><SheetDescription>Wallet {fmtMoney(detailCustomer?.balance ?? 0)} · spent {fmtMoney(detailCustomer?.spent ?? 0)} · {detailCustomer?.orders ?? 0} orders</SheetDescription></SheetHeader>
          <div className="grid gap-6 px-4 pb-6">
            {detail.isLoading && <Skeleton className="h-40 rounded-2xl" />}
            {detail.error && <p className="text-sm text-destructive">{detail.error.message}</p>}
            {detail.data && (
              <>
                <section>
                  <h3 className="mb-2 text-sm font-semibold">Orders</h3>
                  {!detail.data.orders.length ? <p className="text-sm text-muted-foreground">No orders yet.</p> : (
                    <ul className="divide-y rounded-2xl border">
                      {detail.data.orders.map((o) => (
                        <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
                          <div className="min-w-0"><p className="truncate text-sm font-medium">{o.name}</p><p className="truncate text-xs text-muted-foreground">{fmtTime(o.created_at)} · {o.link}</p></div>
                          <div className="text-right"><StatusBadge status={o.status} /><p className="num mt-1 text-xs">{o.price === null ? "—" : fmtMoney(o.price)}</p></div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <section>
                  <h3 className="mb-2 text-sm font-semibold">Wallet history</h3>
                  {!detail.data.transactions.length ? <p className="text-sm text-muted-foreground">No wallet activity yet.</p> : (
                    <ul className="divide-y rounded-2xl border">
                      {detail.data.transactions.map((t) => (
                        <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
                          <div className="min-w-0"><p className="truncate text-sm font-medium">{t.note || t.kind}</p><p className="text-xs capitalize text-muted-foreground">{t.kind} · {fmtTime(t.created_at)}</p></div>
                          <div className="text-right"><p className={`num text-sm font-semibold ${t.amount < 0 ? "text-destructive" : "text-primary"}`}>{t.amount > 0 ? "+" : ""}{fmtMoney(t.amount)}</p><p className="num text-xs text-muted-foreground">{fmtMoney(t.balance_after)}</p></div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={access !== null} onOpenChange={(o) => { if (!o && !accessMutation.isPending) setAccess(null); }}>
        <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
          <DialogHeader><DialogTitle>{access?.enabled ? "Grant admin access?" : "Remove admin access?"}</DialogTitle><DialogDescription className="break-words">{access?.email}</DialogDescription></DialogHeader>
          <p className="text-sm text-muted-foreground">{access?.enabled ? "This account will have full access to providers, pricing, orders, customers and settings, including adding other admins." : "This account will lose admin controls but keep its customer account and orders."}</p>
          <DialogFooter><Button variant="outline" disabled={accessMutation.isPending} onClick={() => setAccess(null)}>Cancel</Button><Button variant={access?.enabled ? "default" : "destructive"} disabled={accessMutation.isPending || !access} onClick={() => { if (access) accessMutation.mutate(access); }}>{accessMutation.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />}{access?.enabled ? "Confirm admin access" : "Remove access"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

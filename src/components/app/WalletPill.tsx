import { Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWallet } from "@/hooks/use-data";
import { fmtMoney } from "@/lib/money";
import { SUPPORT_URL } from "@/lib/support";

export function WalletPill() {
  const { data } = useWallet();
  return (
    <div className="mt-4 flex items-center gap-2 rounded-2xl border border-sidebar-border bg-sidebar-accent/60 px-3 py-2 md:mt-6">
      <Wallet className="size-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-sidebar-foreground/70">Wallet</p>
        <p className="num truncate text-sm font-semibold text-sidebar-foreground">{fmtMoney(data?.balance ?? 0)}</p>
      </div>
      <Button size="icon" variant="outline" className="size-8 shrink-0 rounded-full" aria-label="Add funds" title="Add funds via Telegram" asChild>
        <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer" aria-label="Add funds"><Plus /></a>
      </Button>
    </div>
  );
}

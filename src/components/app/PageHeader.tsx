import type { ReactNode } from "react";
export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex min-h-16 items-center gap-4 border-b bg-background/90 px-8 backdrop-blur">
      <h1 className="text-xl font-bold tracking-tight">{title}</h1>
      <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>
      <div className="flex shrink-0 items-center gap-2">{actions}</div>
    </header>
  );
}

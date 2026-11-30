"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Scissors } from "lucide-react";
import { ARTISAN_NAV } from "@/lib/artisan";
import { cn } from "@/lib/utils";

export function ArtisanNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Artisan workspace"
      className="flex flex-wrap items-center gap-1 rounded-3xl border border-border bg-card p-2"
    >
      <span className="mr-1 inline-flex items-center gap-1.5 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
        <Scissors aria-hidden="true" className="size-3.5" strokeWidth={1.8} />
        Your studio
      </span>
      {ARTISAN_NAV.map((item) => {
        const active =
          item.href === "/artisan"
            ? pathname === "/artisan"
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

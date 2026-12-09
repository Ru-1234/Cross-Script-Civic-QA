"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEngine } from "./EngineProvider";

const NAV = [
  { href: "/", label: "Ask" },
  { href: "/evaluation", label: "Evaluation" },
  { href: "/how-it-works", label: "How it works" },
];

export function Header() {
  const path = usePathname();
  const { modelStatus, progress } = useEngine();

  return (
    <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-5 pb-6 pt-6 sm:px-8">
      <Link href="/" className="group flex items-center gap-3" aria-label="Cross-Script Civic QA, home">
        <Emblem />
        <span className="leading-tight">
          <span className="block text-[1.05rem] font-bold tracking-tight">Cross-Script Civic QA</span>
          <span className="urdu block text-[0.8rem] leading-[1.6] text-muted" lang="ur">
            شہری سوال و جواب
          </span>
        </span>
      </Link>

      <nav aria-label="Main" className="order-3 w-full sm:order-none sm:w-auto">
        <ul className="flex gap-1 rounded-lg border border-line bg-sheet p-1">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`block rounded-md px-3.5 py-1.5 text-[0.95rem] transition-colors ${
                    active ? "bg-green text-white" : "text-ink hover:bg-green-tint"
                  }`}
                >
                  {n.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="ml-auto text-sm" role="status" aria-live="polite">
        {modelStatus === "ready" && (
          <span className="inline-flex items-center gap-2 text-green">
            <span className="h-2 w-2 rounded-full bg-green" aria-hidden />
            Semantic model ready
          </span>
        )}
        {modelStatus === "loading" && (
          <span className="inline-flex items-center gap-2 text-muted">
            <span className="relative h-1.5 w-20 overflow-hidden rounded-full bg-line" aria-hidden>
              <span className="absolute inset-y-0 left-0 bg-green transition-[width]" style={{ width: `${Math.max(progress, 4)}%` }} />
            </span>
            Loading semantic model{progress > 0 ? ` ${Math.round(progress)}%` : ""}
          </span>
        )}
        {modelStatus === "error" && <span className="text-amber">Keyword search only: semantic model unavailable</span>}
      </div>
    </header>
  );
}

/** Product mark: a green document booklet with a violet citation stamp. Deliberately not an official emblem. */
function Emblem() {
  return (
    <svg width="34" height="42" viewBox="0 0 34 42" aria-hidden className="shrink-0">
      <rect x="1" y="1" width="30" height="38" rx="4" fill="var(--color-green)" />
      <rect x="6" y="9" width="16" height="2.2" rx="1.1" fill="#fff" fillOpacity=".85" />
      <rect x="6" y="14.5" width="12" height="2.2" rx="1.1" fill="#fff" fillOpacity=".6" />
      <rect x="6" y="20" width="14" height="2.2" rx="1.1" fill="#fff" fillOpacity=".6" />
      <circle cx="25" cy="32" r="7.5" fill="var(--color-paper)" stroke="var(--color-stamp)" strokeWidth="2" />
      <path d="m21.6 32 2.4 2.4 4.4-4.8" fill="none" stroke="var(--color-stamp)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

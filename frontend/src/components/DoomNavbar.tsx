"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { checkHealth } from "@/lib/api";

export function DoomNavbar() {
  const pathname = usePathname();
  const [backendStatus, setBackendStatus] = useState<
    "checking" | "online" | "offline"
  >("checking");

  useEffect(() => {
    let active = true;

    async function probe() {
      try {
        const res = await checkHealth();
        if (active) {
          setBackendStatus(res.status === "ok" ? "online" : "offline");
        }
      } catch {
        if (active) {
          setBackendStatus("offline");
        }
      }
    }

    void probe();
    const timer = window.setInterval(probe, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const navItems = [
    { href: "/", label: "Book" },
    { href: "/bookings", label: "Manage Booking" },
    { href: "/staff", label: "Staff Queue" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-doom-border bg-doom-obsidian/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-doom-border-bright bg-doom-armor text-doom-glow">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 4v16M4 12h16"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="text-sm font-semibold tracking-tight text-doom-text">
            DoomMed
          </span>
        </Link>

        <div className="flex items-center gap-3 sm:gap-4">
          <nav aria-label="Primary" className="flex items-center gap-1">
            {navItems.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-doom-plate text-doom-glow"
                      : "text-doom-muted hover:bg-doom-armor hover:text-doom-text"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div
            className="flex items-center gap-1.5 border-l border-doom-border pl-3 text-xs text-doom-muted"
            title="FastAPI Backend Health (/health)"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendStatus === "online"
                  ? "bg-doom-glow"
                  : backendStatus === "checking"
                    ? "animate-pulse bg-doom-dim"
                    : "bg-zinc-600"
              }`}
            />
            <span>
              {backendStatus === "online"
                ? "Online"
                : backendStatus === "checking"
                  ? "Checking"
                  : "Offline"}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}

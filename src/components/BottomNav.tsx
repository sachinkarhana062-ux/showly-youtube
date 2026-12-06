"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Archive, Compass, PlayCircle, User, Users } from "lucide-react";

function BottomNavInner() {
  const pathname = usePathname();

  const isWatch = pathname === "/";
  const isFeed = pathname.startsWith("/feed");
  const isExplore =
    pathname.startsWith("/explore") || pathname.startsWith("/c/");
  const isVault = pathname.startsWith("/vault");
  const isProfile = pathname.startsWith("/profile");

  const tabs = [
    { href: "/", label: "Watch", active: isWatch, Icon: PlayCircle },
    { href: "/feed", label: "Feed", active: isFeed, Icon: Users },
    { href: "/explore", label: "Explore", active: isExplore, Icon: Compass },
    { href: "/vault", label: "Vault", active: isVault, Icon: Archive },
    { href: "/profile", label: "Profile", active: isProfile, Icon: User },
  ];

  return (
    <div className="mx-auto flex max-w-2xl items-center justify-around px-2 py-2">
      {tabs.map(({ href, label, active, Icon }) => (
        <Link
          key={href}
          href={href}
          className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition ${
            active ? "text-purple-400" : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Icon className="h-5 w-5" />
          <span>{label}</span>
        </Link>
      ))}
    </div>
  );
}

export function BottomNav() {
  return (
    <nav
      aria-label="Primary Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800/90 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <Suspense fallback={<div className="h-12" />}>
        <BottomNavInner />
      </Suspense>
    </nav>
  );
}

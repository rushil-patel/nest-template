"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { IconBell, IconHome, IconMe, IconPeople, IconPlus } from "./icons";

/**
 * The system's BottomNav: four destinations with the coral add button raised in the middle (parents, and
 * guests a parent has allowed to share).
 * That button is the screen's one primary action. Hidden on the composer and while a Sheet is open.
 */
export function TabBar({ canAdd, unread }: { canAdd: boolean; unread: number }) {
  const path = usePathname();
  // The unread count also shows on the Home Screen icon (installed app, where supported).
  useEffect(() => {
    if (!("setAppBadge" in navigator)) return;
    (unread > 0 ? navigator.setAppBadge(unread) : navigator.clearAppBadge()).catch(() => {});
  }, [unread]);
  if (path.startsWith("/new")) return null;
  const tabs = [
    { href: "/", label: "Moments", Icon: IconHome, on: path === "/" || path.startsWith("/gallery") },
    { href: "/people", label: "People", Icon: IconPeople, on: path.startsWith("/people") },
    { href: "/activity", label: "Activity", Icon: IconBell, on: path.startsWith("/activity"), badge: unread },
    { href: "/me", label: "You", Icon: IconMe, on: path.startsWith("/me") },
  ];

  const tab = ({ href, label, Icon, on, badge }: (typeof tabs)[number]) => (
    <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`lp-nav__tab${on ? " is-active" : ""}`}>
      <span className="lp-nav__icon relative" aria-hidden>
        <Icon />
        {!!badge && (
          <span className="lp-anim-slap absolute -top-1 right-1 flex h-[20px] min-w-[20px] items-center justify-center rounded-full border-2 border-[var(--nav-bg)] bg-coral px-1 text-[11px] leading-none font-bold text-on-color">
            {badge > 9 ? "9+" : badge}
          </span>
        )}
      </span>
      <span className="lp-nav__label">
        {label}
        {!!badge && <span className="sr-only">, {badge} new</span>}
      </span>
    </Link>
  );

  return (
    <div className="nest-nav fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md">
      <nav className="lp-nav" aria-label="Main">
        {tabs.slice(0, 2).map(tab)}
        {canAdd && (
          <Link href="/new" className="lp-nav__action" aria-label="Add a moment">
            <IconPlus />
          </Link>
        )}
        {tabs.slice(2).map(tab)}
      </nav>
    </div>
  );
}

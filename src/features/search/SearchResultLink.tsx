"use client";

import Link from "next/link";
import {
  trackSearchResultClick,
  type SearchResultClick,
} from "@/features/analytics/posthog";

type Props = {
  href: string;
  result: SearchResultClick;
  className?: string;
  children: React.ReactNode;
};

export function SearchResultLink({ href, result, className, children }: Props) {
  return (
    <Link
      href={href}
      onClick={() => trackSearchResultClick(result)}
      className={className}
    >
      {children}
    </Link>
  );
}

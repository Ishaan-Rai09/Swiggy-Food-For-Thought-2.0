"use client";

import { AppShellLoader } from "@/components/shell/app-shell-loader";

export default function OrganiserLayout({ children }: { children: React.ReactNode }) {
  return <AppShellLoader role="organiser">{children}</AppShellLoader>;
}

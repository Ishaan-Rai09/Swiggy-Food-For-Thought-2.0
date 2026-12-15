"use client";

import { AppShellLoader } from "@/components/shell/app-shell-loader";

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <AppShellLoader role="student">{children}</AppShellLoader>;
}

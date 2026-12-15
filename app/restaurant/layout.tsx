"use client";

import { AppShellLoader } from "@/components/shell/app-shell-loader";

export default function RestaurantLayout({ children }: { children: React.ReactNode }) {
  return <AppShellLoader role="restaurant">{children}</AppShellLoader>;
}

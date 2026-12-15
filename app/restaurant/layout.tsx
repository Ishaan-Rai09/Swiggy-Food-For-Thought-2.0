import { requireRole } from "@/lib/server/auth";
import { RealProvider } from "@/lib/real/store";
import { RealShell } from "@/components/shell/real-shell";

export const dynamic = "force-dynamic";

export default async function RestaurantLayout({ children }: { children: React.ReactNode }) {
  await requireRole("restaurant");
  return (
    <RealProvider>
      <RealShell role="restaurant">{children}</RealShell>
    </RealProvider>
  );
}

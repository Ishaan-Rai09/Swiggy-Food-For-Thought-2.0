import { requireRole } from "@/lib/server/auth";
import { RealProvider } from "@/lib/real/store";
import { RealShell } from "@/components/shell/real-shell";

export const dynamic = "force-dynamic";

export default async function OrganiserLayout({ children }: { children: React.ReactNode }) {
  await requireRole("organiser");
  return (
    <RealProvider>
      <RealShell role="organiser">{children}</RealShell>
    </RealProvider>
  );
}

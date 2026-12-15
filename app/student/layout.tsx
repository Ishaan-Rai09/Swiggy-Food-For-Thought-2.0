import { requireRole } from "@/lib/server/auth";
import { RealProvider } from "@/lib/real/store";
import { RealShell } from "@/components/shell/real-shell";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  await requireRole("student");
  return (
    <RealProvider>
      <RealShell role="student">{children}</RealShell>
    </RealProvider>
  );
}

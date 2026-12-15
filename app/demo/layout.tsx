import { AppProvider } from "@/lib/store";
import { ToastHost } from "@/components/toast-host";

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      {children}
      <ToastHost />
    </AppProvider>
  );
}

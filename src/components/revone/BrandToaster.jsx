import { Toaster } from "sonner";
import { CheckCircle2, XCircle, AlertTriangle, Info, Loader2 } from "lucide-react";
import { tr } from "@/i18n";

export default function BrandToaster() {
  return (
    <Toaster
      position="top-right"
      theme="light"
      closeButton
      gap={12}
      offset={16}
      visibleToasts={3}
      icons={{
        success: <CheckCircle2 size={18} style={{ color: "var(--emerald)" }} />,
        error: <XCircle size={18} style={{ color: "var(--crimson)" }} />,
        warning: <AlertTriangle size={18} style={{ color: "var(--amber)" }} />,
        info: <Info size={18} style={{ color: "var(--gold-dark)" }} />,
        loading: <Loader2 size={18} className="animate-spin" style={{ color: "var(--gold)" }} />,
      }}
      toastOptions={{
        style: {
          background: "var(--bg-card)",
          border: "none",
          borderRadius: "var(--r-lg)",
          boxShadow: "var(--shadow-float)",
          color: "var(--text-primary)",
          fontFamily: "var(--font-body)",
          padding: "13px 16px",
          minWidth: "260px",
        },
        classNames: {
          title: tr("!font-display !uppercase !tracking-[0.08em] !text-[12px] !text-[color:var(--text-primary)]"),
          description: tr("!font-body !text-[12px] !text-[color:var(--text-secondary)]"),
          closeButton: "!bg-[color:var(--bg-surface)] !border-0 !text-[color:var(--text-muted)]",
        },
      }}
    />
  );
}
import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

export type UploadStatusKind = "success" | "partial" | "failed";

interface UploadStatusDialogProps {
  kind: UploadStatusKind;
  title: string;
  subtitle: string;
  onDismiss: () => void;
}

export function UploadStatusDialog({ kind, title, subtitle, onDismiss }: UploadStatusDialogProps) {
  const { t } = useTranslation();
  const tone =
    kind === "success"
      ? { color: "text-primary", bg: "bg-primary", icon: CheckCircle2 }
      : kind === "partial"
      ? { color: "text-amber-500", bg: "bg-amber-500", icon: AlertTriangle }
      : { color: "text-destructive", bg: "bg-destructive", icon: XCircle };

  const Icon = tone.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-8 py-4">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={onDismiss} />
      <div className="bg-card/95 border border-border rounded-3xl shadow-xl py-8 px-4 max-w-sm w-full relative z-10 text-center">
        <div className="flex justify-center mb-4">
          <Icon className={`w-12 h-12 ${tone.color}`} />
        </div>
        <h2 className={`font-display font-bold text-lg mb-2 ${tone.color}`}>{title}</h2>
        <p className="font-sans text-sm text-muted-foreground mb-6">{subtitle}</p>
        <button
          onClick={onDismiss}
          className={`w-full ${tone.bg} text-white py-3 rounded-[20px] font-sans font-semibold text-sm`}
        >
          {t('photographer.done')}
        </button>
      </div>
    </div>
  );
}

import { Loader2, AlertTriangle } from "lucide-react";
import type { Session } from "../dashboard";
import { SessionRow } from "./SessionRow";
import { useTranslation } from "react-i18next";

interface RecentSessionsCardProps {
  isLoading: boolean;
  sessions: Session[];
  error?: string;
  onViewAll: () => void;
  onSessionClick: (session: Session) => void;
  onRetry: () => void;
}

export function RecentSessionsCard({
  isLoading,
  sessions,
  error,
  onViewAll,
  onSessionClick,
  onRetry,
}: RecentSessionsCardProps) {
  const { t } = useTranslation();
  const showHeaderLink = !isLoading && !error && sessions.length > 0;

  return (
    <div className="bg-card border border-border rounded-2xl p-5 shadow-sm flex flex-col h-full min-h-[300px]">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-lg text-foreground">{t('photographer.recent_sessions')}</h3>
        {showHeaderLink && (
          <button
            onClick={onViewAll}
            className="text-sm font-semibold text-[#2563EB] hover:underline"
          >
            {t('photographer.view_all')}
          </button>
        )}
      </div>

      <div className="flex-1 flex flex-col">
        {isLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
            <Loader2 className="w-8 h-8 animate-spin mb-4 text-primary" />
            <p className="text-sm">{t('photographer.loading_sessions')}</p>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
            <AlertTriangle className="w-8 h-8 text-destructive mb-3" />
            <p className="text-sm mb-4 text-center">{error}</p>
            <button
              onClick={onRetry}
              className="px-4 py-2 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium hover:bg-secondary/80 transition-colors"
            >
              {t('photographer.retry')}
            </button>
          </div>
        ) : sessions.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-muted-foreground text-sm">{t('photographer.no_sessions_yet')}</p>
          </div>
        ) : (
          <div className="flex flex-col">
            {sessions.slice(0, 3).map((session, index) => (
              <div key={session.id}>
                <SessionRow session={session} onClick={() => onSessionClick(session)} />
                {index < Math.min(sessions.length, 3) - 1 && (
                  <div className="h-px bg-border my-1 ml-[60px]" />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

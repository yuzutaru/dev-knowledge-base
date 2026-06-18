import { Image as ImageIcon, Film, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { formatCurrency } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import type { Session } from "../dashboard";

interface SessionRowProps {
  session: Session;
  onClick: () => void;
}

function formatShortDate(isoDate: string) {
  try {
    return format(new Date(isoDate), "MMM d");
  } catch (e) {
    return "Unknown date";
  }
}

function countsLabel(photoCount: number, videoCount: number) {
  const parts = [];
  if (photoCount > 0) parts.push(`${photoCount} photo${photoCount === 1 ? "" : "s"}`);
  if (videoCount > 0) parts.push(`${videoCount} video${videoCount === 1 ? "" : "s"}`);
  if (parts.length === 0) return "0 photos";
  return parts.join(", ");
}

function priceLabel(cents: number, currency: string) {
  // formatCurrency from utils assumes USD and takes cents, so we'll use it
  // and append " / photo"
  return `${formatCurrency(cents)} / photo`;
}

function bundleLabel(bundleCount: number) {
  if (bundleCount === 0) return "no bundles";
  if (bundleCount === 1) return "1 bundle";
  return `${bundleCount} bundles`;
}

export function SessionRow({ session, onClick }: SessionRowProps) {
  const isVideoOnly = session.photoCount === 0 && session.videoCount > 0;
  const thumbnailUrl = session.previewImagePath 
    ? supabase.storage.from('content-previews').getPublicUrl(session.previewImagePath).data.publicUrl 
    : null;

  return (
    <div
      onClick={onClick}
      className="flex items-center p-3 rounded-xl hover:bg-muted/50 cursor-pointer transition-colors border border-transparent hover:border-border"
    >
      {/* Leading thumbnail placeholder */}
      <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 mr-4 overflow-hidden">
        {thumbnailUrl ? (
          <img src={thumbnailUrl} alt={session.spot_name} className="w-full h-full object-cover" />
        ) : isVideoOnly ? (
          <Film className="w-5 h-5 text-primary" />
        ) : (
          <ImageIcon className="w-5 h-5 text-primary" />
        )}
      </div>

      {/* Middle VStack */}
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div className="flex items-center text-sm truncate">
          <span className="font-bold text-foreground truncate">
            {session.spot_flag ? `${session.spot_flag} ` : ""}
            {session.spot_name}
          </span>
          <span className="mx-1.5 text-muted-foreground font-bold">·</span>
          <span className="text-muted-foreground whitespace-nowrap">
            {formatShortDate(session.surf_date)}
          </span>
        </div>
        <div className="flex items-center text-xs text-muted-foreground truncate mt-0.5">
          <span>{countsLabel(session.photoCount, session.videoCount)}</span>
          <span className="mx-1.5 font-bold">·</span>
          <span>{priceLabel(session.singlePhotoPriceCents, session.currency)}</span>
          <span className="mx-1.5 font-bold">·</span>
          <span>{bundleLabel(session.bundleCount)}</span>
        </div>
      </div>

      {/* Trailing */}
      <div className="shrink-0 ml-3 text-muted-foreground/50">
        <ChevronRight className="w-5 h-5" />
      </div>
    </div>
  );
}

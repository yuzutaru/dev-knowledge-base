import { useState, useEffect } from "react";
import { Link } from "wouter";
import { supabase } from "@/lib/supabase";
import { format } from "date-fns";
import { formatCurrency } from "@/lib/utils";
import { CloudUpload, Image as ImageIcon, Calendar, Clock, Waves, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useTranslation } from "react-i18next";

interface Session {
  session_id: string;
  spot_name: string;
  spot_flag: string;
  created_at: string;
  single_photo_price_cents: number;
  currency: string;
  bundles: any[];
  media_count: number;
  latest_captured_at: string | null;
  revenue?: number;
  previewImagePath?: string;
}

export function PhotographerSessions() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchSessions = async () => {
    if (!user) return;
    setIsLoading(true);
    
    try {
      const { data, error } = await supabase.rpc('my_photographer_sessions');

      if (error) throw error;

      // For each session, get revenue
      const sessionsWithStats = await Promise.all((data || []).map(async (s: any) => {
        // Revenue is from purchases
        const { data: purchases } = await supabase
          .from('photographer_purchases')
          .select('subtotal_cents')
          .eq('session_id', s.session_id)
          .eq('status', 'paid');

        const totalRevenue = purchases?.reduce((sum, p) => sum + p.subtotal_cents, 0) || 0;

        return {
          ...s,
          media_count: Number(s.media_count || 0),
          revenue: totalRevenue,
          previewImagePath: s.preview_image_path || undefined
        };
      }));

      setSessions(sessionsWithStats);
    } catch (err) {
      console.error("Failed to fetch sessions:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, [user]);

  return (
    <div className="min-h-screen bg-muted/30 pt-24 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">{t('photographer.sessions')}</h1>
            <p className="text-muted-foreground mt-1">{t('photographer.manage_sessions')}</p>
          </div>
          
          <Link href="/photographer/upload-session" className="bg-slate-900 text-white px-5 py-2.5 rounded-xl font-medium hover:bg-slate-800 transition-all flex items-center gap-2 shadow-sm">
            <CloudUpload className="w-5 h-5" /> {t('photographer.upload_session')}
          </Link>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sessions.map(session => (
              <Link key={session.session_id} href={`/photographer/sessions/${session.session_id}`}>
                <div className="bg-card border border-border rounded-2xl p-6 shadow-sm hover:shadow-xl hover:-translate-y-1 hover:border-primary/50 transition-all cursor-pointer group overflow-hidden">
                  <div className="flex justify-between items-start mb-4">
                    <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform overflow-hidden">
                      {session.previewImagePath ? (
                        <img 
                          src={supabase.storage.from('content-previews').getPublicUrl(session.previewImagePath).data.publicUrl} 
                          alt={session.spot_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Waves className="w-6 h-6 text-primary" />
                      )}
                    </div>
                    <div className="text-right">
                      <span className="inline-block px-2 py-1 bg-green-100 text-green-800 text-xs font-bold rounded border border-green-200">
                        {formatCurrency(session.revenue || 0)}
                      </span>
                    </div>
                  </div>
                  
                  <h3 className="font-bold text-xl text-foreground mb-1 group-hover:text-primary transition-colors">{session.spot_flag} {session.spot_name}</h3>
                  <div className="space-y-2 mt-4 text-sm text-muted-foreground">
                    <p className="flex items-center gap-2"><Calendar className="w-4 h-4" /> {format(new Date(session.created_at), "EEEE, MMM d, yyyy")}</p>
                    <p className="flex items-center gap-2"><ImageIcon className="w-4 h-4" /> {session.media_count} {t('photographer.photos_uploaded')}</p>
                  </div>
                  
                  <div className="mt-6 pt-4 border-t border-border flex justify-between text-sm font-medium">
                    <span className="text-foreground">{session.spot_name}</span>
                    <span className="text-primary group-hover:translate-x-1 transition-transform">{t('photographer.manage')} &rarr;</span>
                  </div>
                </div>
              </Link>
            ))}
            
            {sessions.length === 0 && (
              <div className="col-span-full py-20 text-center bg-card rounded-2xl border border-dashed border-border">
                <Waves className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-50" />
                <h3 className="text-lg font-bold text-foreground">{t('photographer.no_sessions_yet')}</h3>
                <p className="text-muted-foreground">{t('photographer.create_first_session')}</p>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { formatCurrency } from "@/lib/utils";
import { DollarSign, Image as ImageIcon, Waves, Activity, Plus } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Link, useLocation } from "wouter";
import { format } from "date-fns";
import { useAuth } from "@/lib/auth-context";
import { RecentSessionsCard } from "./components/RecentSessionsCard";
import { useTranslation } from "react-i18next";

interface DashboardStats {
  totalRevenue: number;
  pendingPayout: number;
  totalPhotosSold: number;
  totalSessions: number;
}

export interface Session {
  id: string;
  created_at: string;
  surf_date: string;
  spot_name: string;
  spot_flag?: string;
  singlePhotoPriceCents: number;
  currency: string;
  photoCount: number;
  videoCount: number;
  bundleCount: number;
  previewImagePath?: string;
}

export function PhotographerDashboard() {
  const { t } = useTranslation();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [, navigate] = useLocation();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();

  const fetchDashboardData = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setError(undefined);
    try {
      // 1. Fetch Stats
      const { data: statsData, error: statsError } = await supabase.rpc('photographer_dashboard_stats');
      if (statsError) throw new Error(statsError.message);

      setStats({
        totalRevenue: statsData.total_revenue_cents,
        pendingPayout: statsData.pending_payout_cents,
        totalPhotosSold: statsData.photos_sold,
        totalSessions: statsData.total_sessions
      });

      // 2. Fetch Recent Sessions
      const { data: recentSessionsData, error: sessionsError } = await supabase.rpc('my_recent_photographer_sessions', { days: 30 });
      if (sessionsError) throw new Error(sessionsError.message);

      const recentSessions = (recentSessionsData || []).map((item: any) => ({
        id: item.session_id,
        created_at: item.created_at,
        surf_date: item.latest_captured_at || item.created_at,
        spot_name: item.spot_name || 'Unknown',
        spot_flag: item.spot_flag ?? undefined,
        singlePhotoPriceCents: item.single_photo_price_cents || 0,
        currency: item.currency || 'USD',
        photoCount: Number(item.media_count || 0),
        videoCount: 0,
        bundleCount: Array.isArray(item.bundles) ? item.bundles.length : 0,
        previewImagePath: item.preview_image_path || undefined,
      }))
      .sort((a: Session, b: Session) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5);

      setSessions(recentSessions);
    } catch (err) {
      console.error("Dashboard data fetch error:", err);
      setError("Failed to load dashboard data. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    // Wait for auth to finish resolving
    if (isAuthLoading) return;

    // Not logged in or anonymous user → send to login
    if (!user || user.is_anonymous) {
      navigate("/auth/login");
      return;
    }

    fetchDashboardData();
  }, [user, isAuthLoading, fetchDashboardData, navigate]);

  if (isAuthLoading) return <div className="p-8 mt-16 text-center"><Loader2 className="w-8 h-8 animate-spin mx-auto text-primary" /></div>;

  // Mock data for chart based on recent sessions
  const chartData = sessions.slice(0, 7).reverse().map((s: any) => ({
    name: format(new Date(s.created_at), "MMM d"),
    revenue: (s.revenue || Math.floor(Math.random() * 5000 + 1000)) / 100
  }));

  return (
    <div className="min-h-screen bg-muted/30 pt-24 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">{t('photographer.dashboard')}</h1>
            <p className="text-muted-foreground mt-1">{t('photographer.overview')}</p>
          </div>
          <Link 
            href="/photographer/upload-session" 
            className="bg-primary text-white px-5 py-2.5 rounded-xl font-semibold hover:bg-primary/90 transition-all flex items-center gap-2 shadow-lg shadow-primary/20"
          >
            <Plus className="w-4 h-4" /> {t('photographer.new_session')}
          </Link>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard 
            title={t('photographer.total_revenue')} 
            value={formatCurrency(stats?.totalRevenue || 0)} 
            icon={<DollarSign className="w-5 h-5" />} 
            trend="+12% this week"
            trendUp
          />
          <StatCard 
            title={t('photographer.pending_payout')} 
            value={formatCurrency(stats?.pendingPayout || 0)} 
            icon={<Activity className="w-5 h-5" />} 
            color="text-amber-600"
            bg="bg-amber-100"
          />
          <StatCard 
            title={t('photographer.photos_sold')} 
            value={stats?.totalPhotosSold || 0} 
            icon={<ImageIcon className="w-5 h-5" />} 
            color="text-secondary"
            bg="bg-secondary/20"
          />
          <StatCard 
            title={t('photographer.total_sessions')} 
            value={stats?.totalSessions || 0} 
            icon={<Waves className="w-5 h-5" />} 
            color="text-accent"
            bg="bg-accent/20"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Chart */}
          <div className="lg:col-span-2 bg-card border border-border rounded-2xl p-6 shadow-sm">
            <h3 className="font-bold text-lg text-foreground mb-6">{t('photographer.recent_revenue')}</h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={(val) => `$${val}`} />
                  <Tooltip 
                    cursor={{ fill: 'hsl(var(--muted))' }}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}
                  />
                  <Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} maxBarSize={50} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Recent Sessions List */}
          <RecentSessionsCard
            isLoading={isLoading}
            sessions={sessions}
            error={error}
            onViewAll={() => navigate("/photographer/sessions")}
            onSessionClick={(s) => navigate(`/photographer/sessions/${s.id}`)}
            onRetry={fetchDashboardData}
          />
        </div>

      </div>
    </div>
  );
}

function Loader2(props: any) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

function StatCard({ title, value, icon, trend, trendUp, color = "text-primary", bg = "bg-primary/10" }: any) {
  return (
    <div className="bg-card border border-border rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-4">
        <div className={`p-3 rounded-xl ${bg} ${color}`}>
          {icon}
        </div>
        {trend && (
          <span className={`text-xs font-bold px-2 py-1 rounded-md ${trendUp ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
            {trend}
          </span>
        )}
      </div>
      <div>
        <p className="text-sm font-medium text-muted-foreground mb-1">{title}</p>
        <h4 className="text-3xl font-display font-bold text-foreground">{value}</h4>
      </div>
    </div>
  );
}

import { useState, useEffect } from "react";
import { useRoute, Link, useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { useDropzone } from "react-dropzone";
import { 
  ArrowLeft, 
  UploadCloud, 
  Loader2, 
  Image as ImageIcon, 
  Plus, 
  Trash2, 
  Save, 
  Coins, 
  ChevronDown, 
  Tag, 
  AlertTriangle, 
  Calendar, 
  Clock 
} from "lucide-react";
import { format } from "date-fns";
import { formatCurrency } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth-context";
import { useTranslation } from "react-i18next";

interface Session {
  session_id: string;
  photographer_id: string;
  surf_spot_id: string;
  single_photo_price_cents: number;
  currency: string;
  bundles: any[];
  media_count: number;
  latest_captured_at: string | null;
  surf_date: string | null;
  time_from: string | null;
  time_to: string | null;
  spot_name: string;
  spot_flag: string;
  created_at: string;
  region?: string;
  country?: string;
}

interface MediaItem {
  id: string;
  media_type: string;
  original_path: string;
  reservation_id: string | null;
  preview_image_path: string | null;
  preview_clip_path: string | null;
  preview_ready: boolean;
  duration_ms: number | null;
  size_bytes: number;
  captured_at: string;
  capture_timezone: string;
  price_cents: number | null;
  ai_tags: any;
  created_at: string;
  expires_at: string;
}

interface BundleTier {
  id: string;
  quantity: number;
  price_cents: number;
}

export function PhotographerSessionDetail() {
  const { t } = useTranslation();
  const [, params] = useRoute("/photographer/sessions/:id");
  const sessionId = params?.id || "";
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const [session, setSession] = useState<Session | null>(null);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [revenue, setRevenue] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [photographerProfile, setPhotographerProfile] = useState<{ user_name: string | null; full_name: string | null } | null>(null);
  // Form states
  const [currency, setCurrency] = useState("USD");
  const [singlePhotoPriceCents, setSinglePhotoPriceCents] = useState(500);
  const [bundleTiers, setBundleTiers] = useState<BundleTier[]>([]);

  // Custom Price Modal states
  const [selectedMediaItem, setSelectedMediaItem] = useState<MediaItem | null>(null);
  const [customPriceMode, setCustomPriceMode] = useState<"session" | "custom">("session");
  const [customPriceCents, setCustomPriceCents] = useState(0);

  // Deletion modals state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Fetch photographer profile
  const fetchPhotographerProfile = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from("photographer_profiles")
        .select("user_name, full_name")
        .eq("id", user.id)
        .single();
      if (!error && data) {
        setPhotographerProfile(data);
      }
    } catch (e) {
      console.error("Failed to fetch photographer profile:", e);
    }
  };

  useEffect(() => {
    if (user) {
      fetchPhotographerProfile();
    }
  }, [user]);


  // Poll for unready previews so they load dynamically
  useEffect(() => {
    const hasUnreadyItems = mediaItems.some(item => !item.preview_ready);
    if (!hasUnreadyItems) return;

    const interval = setInterval(() => {
      fetchSession();
    }, 3000);

    return () => clearInterval(interval);
  }, [mediaItems]);



  const fetchSession = async () => {
    if (!sessionId) return;
    setIsLoading(true);
    try {
      // 1. Fetch photographer sessions using RPC and filter by ID
      const { data: sessionData, error: sessionError } = await supabase.rpc('my_photographer_sessions');
      if (sessionError) throw sessionError;

      const currentSession = (sessionData || []).find((s: any) => s.session_id === sessionId);
      if (!currentSession) throw new Error("Session not found");

      // Fetch region and country from surf_spots using the session's spot_id
      try {
        const { data: sessionRecord, error: recordError } = await supabase
          .from('photographer_sessions')
          .select('surf_spot_id')
          .eq('id', sessionId)
          .single();
        
        if (!recordError && sessionRecord) {
          const { data: spotData } = await supabase
            .from('surf_spots')
            .select('region, country')
            .eq('id', sessionRecord.surf_spot_id)
            .single();
          
          if (spotData) {
            currentSession.region = spotData.region;
            currentSession.country = spotData.country;
          }
        }
      } catch (e) {
        console.error("Failed to load region/country:", e);
      }

      setSession(currentSession);
      setCurrency(currentSession.currency || "USD");
      setSinglePhotoPriceCents(currentSession.single_photo_price_cents || 500);

      // Seed bundle tiers with randomized IDs for editing keys
      const initialBundles = (currentSession.bundles || []).map((b: any) => ({
        id: Math.random().toString(),
        quantity: b.quantity,
        price_cents: b.price_cents
      }));
      setBundleTiers(initialBundles);

      // 2. Fetch session media
      const { data: mediaData, error: mediaError } = await supabase.rpc('my_session_media', { p_session_id: sessionId });
      if (mediaError) throw mediaError;
      setMediaItems(mediaData || []);

      // 3. Fetch revenue
      const { data: purchases, error: purchaseError } = await supabase
        .from('photographer_purchases')
        .select('subtotal_cents')
        .eq('session_id', sessionId)
        .eq('status', 'paid');
      
      if (purchaseError) throw purchaseError;
      const totalRevenue = purchases?.reduce((sum, p) => sum + p.subtotal_cents, 0) || 0;
      setRevenue(totalRevenue);

    } catch (err: any) {
      console.error(err);
      toast({ title: "Failed to load session", description: err.message || "An error occurred.", variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, [sessionId]);

  const onDrop = (acceptedFiles: File[]) => {
    setFiles(prev => [...prev, ...acceptedFiles]);
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/jpeg': [], 'image/png': [] }
  });

  const handleUpload = async () => {
    if (files.length === 0 || !user || !session) return;
    setIsUploading(true);
    
    try {
      for (const file of files) {
        // 1. Get upload slot
        const fileExt = file.name.split('.').pop();
        const fileName = `${Math.random().toString(36).substring(2)}.${fileExt}`;
        const originalPath = `${user.id}/${fileName}`;

        const { data: slot, error: slotError } = await supabase.rpc('request_photographer_upload_slot', {
          p_original_path: originalPath,
          p_size_bytes: file.size
        });

        if (slotError) throw slotError;

        // 2. Upload original to content-originals bucket
        const { error: uploadError } = await supabase.storage
          .from('content-originals')
          .upload(originalPath, file);

        if (uploadError) throw uploadError;

        // 3. Finalize media
        const { error: finalizeError } = await supabase.rpc('create_photographer_media', {
          p_media_type: 'photo',
          p_original_path: originalPath,
          p_session_id: session.session_id,
          p_captured_at: new Date().toISOString(),
          p_capture_timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          p_reservation_id: slot.id,
          p_single_photo_price_cents: singlePhotoPriceCents
        });

        if (finalizeError) throw finalizeError;
      }

      toast({ title: "Upload complete", description: `Successfully uploaded ${files.length} photos.` });
      setFiles([]);
      fetchSession();
    } catch (err: any) {
      console.error(err);
      toast({ title: "Upload failed", description: err.message || "Something went wrong.", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  // Pricing Changes Save Flow
  const handleSaveChanges = async () => {
    if (!session || !user) return;
    setIsSaving(true);

    try {
      // 1. Update pricing on sessions
      const { error: sessionError } = await supabase
        .from('photographer_sessions')
        .update({ 
          single_photo_price_cents: singlePhotoPriceCents
        })
        .eq('id', sessionId);
      
      if (sessionError) throw sessionError;

      // 2. Update currency on photographer profile
      const { error: profileError } = await supabase
        .from('photographer_profiles')
        .update({ currency })
        .eq('id', user.id);
      
      if (profileError) throw profileError;

      // 3. Delete and Re-insert bundle tiers (bulk transaction)
      const { error: deleteTiersError } = await supabase
        .from('photographer_bundle_tiers')
        .delete()
        .eq('session_id', sessionId);
      
      if (deleteTiersError) throw deleteTiersError;

      if (bundleTiers.length > 0) {
        const { error: insertTiersError } = await supabase
          .from('photographer_bundle_tiers')
          .insert(bundleTiers.map(t => ({
            session_id: sessionId,
            quantity: t.quantity,
            price_cents: t.price_cents
          })));
        
        if (insertTiersError) throw insertTiersError;
      }

      toast({ title: "Changes saved", description: "Pricing and bundle tier updates are live." });
      fetchSession();
    } catch (err: any) {
      console.error(err);
      toast({ title: "Failed to save pricing", description: err.message || "An error occurred.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  // Delete entire session flow
  const handleDeleteSession = async () => {
    if (!session) return;
    setIsDeleting(true);
    setShowDeleteConfirm(false);

    try {
      // 1. Gather all file paths from current media items
      const originalPaths = mediaItems.map(item => item.original_path).filter(Boolean);
      const previewPaths = mediaItems.map(item => item.preview_image_path).filter(Boolean) as string[];

      // 2. Remove files from storage
      if (originalPaths.length > 0) {
        const { error: origErr } = await supabase.storage.from('content-originals').remove(originalPaths);
        if (origErr) console.error("Error removing originals:", origErr);
      }
      if (previewPaths.length > 0) {
        const { error: prevErr } = await supabase.storage.from('content-previews').remove(previewPaths);
        if (prevErr) console.error("Error removing previews:", prevErr);
      }

      // 3. Delete session row (cascades database delete to photographer_media and photographer_bundle_tiers)
      const { error: deleteSessionError } = await supabase
        .from('photographer_sessions')
        .delete()
        .eq('id', sessionId);
      
      if (deleteSessionError) throw deleteSessionError;

      toast({ title: "Session deleted", description: "This session and all related files have been wiped out." });
      navigate("/photographer/sessions");
    } catch (err: any) {
      console.error(err);
      toast({ title: "Failed to delete session", description: err.message || "An error occurred.", variant: "destructive" });
    } finally {
      setIsDeleting(false);
    }
  };

  // Delete individual media item
  const handleDeleteMediaItem = async (item: MediaItem) => {
    const confirmDelete = window.confirm("Are you sure you want to delete this photo?");
    if (!confirmDelete) return;

    try {
      // 1. Delete storage files
      if (item.original_path) {
        await supabase.storage.from('content-originals').remove([item.original_path]);
      }
      if (item.preview_image_path) {
        await supabase.storage.from('content-previews').remove([item.preview_image_path]);
      }

      // 2. Delete DB record
      const { error } = await supabase
        .from('photographer_media')
        .delete()
        .eq('id', item.id);
      
      if (error) throw error;

      toast({ title: "Photo deleted", description: "Item successfully removed from this session." });
      fetchSession();
    } catch (err: any) {
      console.error(err);
      toast({ title: "Failed to delete photo", description: err.message || "An error occurred.", variant: "destructive" });
    }
  };

  // Per-photo Price Override modal handling
  const openCustomPriceModal = (item: MediaItem) => {
    setSelectedMediaItem(item);
    if (item.price_cents !== null && item.price_cents !== undefined) {
      setCustomPriceMode("custom");
      setCustomPriceCents(item.price_cents);
    } else {
      setCustomPriceMode("session");
      setCustomPriceCents(singlePhotoPriceCents);
    }
  };

  const handleApplyCustomPrice = async () => {
    if (!selectedMediaItem) return;

    setIsSaving(true);
    try {
      if (customPriceMode === "session") {
        // Clear price override
        const { error } = await supabase
          .from('photographer_media')
          .update({ price_cents: null })
          .eq('id', selectedMediaItem.id);
        
        if (error) throw error;
        toast({ title: "Price reset", description: "This item now uses the session price." });
      } else {
        // Apply custom price override
        const { error } = await supabase.rpc('update_media_price', {
          p_media_id: selectedMediaItem.id,
          p_price_cents: customPriceCents
        });
        
        if (error) throw error;
        toast({ title: "Price override set", description: `Price set to ${formatCurrencyValue(customPriceCents, currency)}.` });
      }
      setSelectedMediaItem(null);
      fetchSession();
    } catch (err: any) {
      console.error(err);
      toast({ title: "Failed to apply price override", description: err.message || "An error occurred.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  // Bundle tiers state modifiers
  const handleAddBundleTier = () => {
    if (bundleTiers.length >= 3) return;
    const nextQty = (bundleTiers[bundleTiers.length - 1]?.quantity || 1) + 5;
    setBundleTiers(prev => [...prev, {
      id: Math.random().toString(),
      quantity: nextQty,
      price_cents: 2000
    }]);
  };

  const handleRemoveBundleTier = (id: string) => {
    setBundleTiers(prev => prev.filter(t => t.id !== id));
  };

  const handleUpdateBundleTier = (id: string, patch: Partial<Omit<BundleTier, "id">>) => {
    setBundleTiers(prev => prev.map(t => t.id === id ? { ...t, ...patch } : t));
  };

  // UI display helpers
  const formatTimeRange = (from?: string | null, to?: string | null) => {
    if (!from && !to) return "All Day";
    
    const formatTime = (timeStr?: string | null) => {
      if (!timeStr || timeStr === "Any") return "Any";
      const parts = timeStr.split(":");
      if (parts.length < 2) return timeStr;
      const hours = parseInt(parts[0], 10);
      const mins = parts[1];
      const ampm = hours >= 12 ? "PM" : "AM";
      const displayHours = hours % 12 === 0 ? 12 : hours % 12;
      return `${displayHours}:${mins} ${ampm}`;
    };

    const fromFormatted = formatTime(from);
    const toFormatted = formatTime(to);

    if (fromFormatted === "Any" && toFormatted === "Any") return "All Day";
    return `${fromFormatted} - ${toFormatted}`;
  };

  const formatCurrencyValue = (cents: number, currCode: string) => {
    const symbol = currCode === "IDR" ? "Rp" : (currCode === "JPY" ? "¥" : (currCode === "EUR" ? "€" : (currCode === "GBP" ? "£" : "$")));
    if (currCode === "IDR") {
      return `Rp ${(cents / 100).toLocaleString("id-ID")}`;
    }
    return `${symbol}${(cents / 100).toFixed(2)}`;
  };

  if (isLoading) return <div className="min-h-screen pt-24 flex justify-center items-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  if (!session) return <div className="min-h-screen pt-24 text-center text-foreground font-sans font-medium">Session not found</div>;

  return (
    <div className="min-h-screen bg-muted/30 pt-24 pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <Link href="/photographer/sessions" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground mb-6 transition-colors font-sans">
          <ArrowLeft className="w-4 h-4 mr-1" /> {t('photographer.back_to_sessions')}
        </Link>
        
        {/* Title Block */}
        <div className="bg-card border border-border rounded-3xl p-6 md:p-8 shadow-sm mb-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <div>
              {session.region && session.country && (
                <p className="text-xs font-bold text-primary uppercase tracking-wider mb-1 font-sans">
                  {session.region} • {session.country}
                </p>
              )}
              <h1 className="text-3xl font-display font-bold text-foreground mb-2 flex items-center gap-2">
                <span className="text-4xl select-none">{session.spot_flag}</span> {session.spot_name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground text-sm font-sans mt-2">
                <p className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-muted-foreground/75" />
                  {session.surf_date ? format(new Date(session.surf_date), "EEEE, MMM d, yyyy") : format(new Date(session.created_at), "EEEE, MMM d, yyyy")}
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-muted-foreground/75" />
                  {formatTimeRange(session.time_from, session.time_to)}
                </p>
              </div>
            </div>
            
            <div className="flex gap-4 w-full md:w-auto">
              <div className="bg-muted/50 px-4 py-2.5 rounded-2xl flex-1 md:flex-initial text-center min-w-[100px] border border-border/30">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">{t('photographer.photos')}</p>
                <p className="text-xl font-bold text-foreground">{mediaItems.length}</p>
              </div>
              <div className="bg-muted/50 px-4 py-2.5 rounded-2xl flex-1 md:flex-initial text-center min-w-[100px] border border-border/30">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">{t('photographer.revenue')}</p>
                <p className="text-xl font-bold text-green-600">{formatCurrencyValue(revenue, currency)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Inventory Card */}
        <div className="bg-card border border-border rounded-3xl p-6 md:p-8 shadow-sm mb-6">
          <div className="flex justify-between items-center mb-6">
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-foreground">{t('photographer.inventory')}</h2>
              <span className="bg-primary/10 text-primary px-2.5 py-0.5 rounded-full text-xs font-bold font-sans">
                {mediaItems.length} {mediaItems.length === 1 ? t('photographer.item') : t('photographer.items')}
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-sans hidden sm:block">{t('photographer.click_photo_override')}</p>
          </div>
          
          {mediaItems.length === 0 ? (
            <div className="py-12 text-center bg-muted/20 border border-dashed border-border rounded-2xl">
              <ImageIcon className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-40" />
              <p className="text-sm font-medium text-muted-foreground">{t('photographer.no_photos_uploaded')}</p>
              <p className="text-xs text-muted-foreground/75 mt-1">{t('photographer.use_upload_zone')}</p>
            </div>
          ) : (
            <div className="flex gap-4 overflow-x-auto pb-4 pt-1 snap-x scrollbar-thin">
              {mediaItems.map((item) => {
                const previewUrl = item.preview_image_path 
                  ? supabase.storage.from('content-previews').getPublicUrl(item.preview_image_path).data.publicUrl
                  : "";
                
                return (
                  <div 
                    key={item.id} 
                    className="relative w-20 h-20 rounded-xl overflow-hidden border border-border group shrink-0 snap-start cursor-pointer hover:border-primary/50 hover:shadow-md transition-all shadow-sm"
                    onClick={() => openCustomPriceModal(item)}
                  >
                    {!item.preview_ready ? (
                      <div className="w-full h-full bg-muted flex flex-col items-center justify-center gap-1">
                        <Loader2 className="w-5 h-5 animate-spin text-primary" />
                        <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-wider">{t('photographer.processing')}</span>
                      </div>
                    ) : previewUrl ? (
                        <img src={previewUrl} alt="Preview" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    ) : (
                      <div className="w-full h-full bg-muted flex items-center justify-center">
                        <ImageIcon className="w-6 h-6 text-muted-foreground/50" />
                      </div>
                    )}
                    
                    {/* Custom price tag badge */}
                    {item.price_cents !== null && item.price_cents !== undefined ? (
                      <div className="absolute top-1 left-1 bg-amber-500 text-white text-[8px] font-bold px-1 rounded flex items-center gap-0.5 shadow-sm">
                        <Tag className="w-2 h-2" />
                        {formatCurrencyValue(item.price_cents, currency)}
                      </div>
                    ) : (
                      <div className="absolute top-1 left-1 bg-black/50 text-white text-[8px] font-bold px-1 rounded flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        {formatCurrencyValue(singlePhotoPriceCents, currency)}
                      </div>
                    )}
                    
                    {/* Delete icon */}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteMediaItem(item);
                      }}
                      className="absolute bottom-1 right-1 bg-black/60 hover:bg-destructive/90 text-white rounded p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm"
                      title="Delete item"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pricing Card */}
        <div className="bg-card border border-border rounded-3xl p-6 md:p-8 shadow-sm mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Coins className="w-5 h-5 text-primary" />
            <h2 className="text-xl font-bold text-foreground">{t('photographer.pricing_bundles')}</h2>
          </div>
          <p className="text-sm text-muted-foreground mb-6">{t('photographer.configure_rates')}</p>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
            {/* Currency selector */}
            <div>
              <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 font-sans">
                {t('photographer.currency')}
              </label>
              <div className="relative">
                <select
                  className="w-full h-11 rounded-xl border border-border bg-background px-3 font-sans text-sm appearance-none outline-none focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  <option value="USD">USD — US Dollar</option>
                  <option value="EUR">EUR — Euro</option>
                  <option value="GBP">GBP — British Pound</option>
                  <option value="AUD">AUD — Australian Dollar</option>
                  <option value="IDR">IDR — Indonesian Rupiah</option>
                  <option value="JPY">JPY — Japanese Yen</option>
                </select>
                <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-muted-foreground pointer-events-none" />
              </div>
            </div>
            
            {/* Single photo price */}
            <div>
              <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 font-sans">
                {t('photographer.price_single_photo')}
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 h-11 focus-within:ring-2 focus-within:ring-primary/20 transition-all">
                <span className="text-sm text-muted-foreground font-medium select-none">
                  {currency === "IDR" ? "Rp" : (currency === "JPY" ? "¥" : (currency === "EUR" ? "€" : (currency === "GBP" ? "£" : "$")))}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  className="w-full bg-transparent outline-none text-sm font-semibold text-foreground"
                  value={singlePhotoPriceCents === 0 ? "" : (singlePhotoPriceCents / 100).toString()}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setSinglePhotoPriceCents(Number.isNaN(val) ? 0 : Math.round(val * 100));
                  }}
                />
              </div>
            </div>
          </div>
          
          {/* Bundle Deals Section */}
          <div className="border-t border-border pt-6">
            <div className="flex justify-between items-center mb-4">
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider font-sans">
                  {t('photographer.bundle_deals')}
                </label>
                <p className="text-xs text-muted-foreground/80 mt-0.5">{t('photographer.let_users_buy')}</p>
              </div>
              <button
                onClick={handleAddBundleTier}
                disabled={bundleTiers.length >= 3}
                className="flex items-center gap-1 text-primary hover:text-primary/80 font-bold text-sm disabled:opacity-50 transition-colors shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t('photographer.add_tier')}
              </button>
            </div>
            
            {bundleTiers.length === 0 ? (
              <p className="text-xs text-muted-foreground italic bg-muted/20 border border-border rounded-2xl p-4 text-center">
                {t('photographer.no_bundle_packages')}
              </p>
            ) : (
              <div className="space-y-3">
                {bundleTiers.map((tier) => (
                  <div key={tier.id} className="flex gap-3 items-center">
                    <div className="flex items-center gap-2 bg-muted/40 rounded-xl px-4 py-2 border border-border/30">
                      <span className="text-xs font-semibold text-muted-foreground">{t('photographer.buy')}</span>
                      <input
                        type="number"
                        min="2"
                        className="w-12 bg-transparent outline-none text-sm font-bold text-foreground text-center"
                        value={tier.quantity}
                        onChange={(e) => handleUpdateBundleTier(tier.id, { quantity: parseInt(e.target.value) || 0 })}
                      />
                      <span className="text-xs font-semibold text-muted-foreground">{t('photographer.photos_label')}</span>
                    </div>
                    
                    <div className="flex flex-1 items-center gap-1.5 bg-muted/40 rounded-xl px-4 py-2 border border-border/30 focus-within:bg-background transition-colors">
                      <span className="text-xs font-semibold text-muted-foreground">{t('photographer.for')}</span>
                      <span className="text-xs font-semibold text-muted-foreground">
                        {currency === "IDR" ? "Rp" : (currency === "JPY" ? "¥" : (currency === "EUR" ? "€" : (currency === "GBP" ? "£" : "$")))}
                      </span>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        className="w-full bg-transparent outline-none text-sm font-bold text-foreground"
                        value={tier.price_cents === 0 ? "" : (tier.price_cents / 100).toString()}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          handleUpdateBundleTier(tier.id, {
                            price_cents: Number.isNaN(val) ? 0 : Math.round(val * 100)
                          });
                        }}
                      />
                    </div>
                    
                    <button
                      onClick={() => handleRemoveBundleTier(tier.id)}
                      className="text-muted-foreground hover:text-destructive p-2.5 rounded-xl border border-transparent hover:border-border hover:bg-muted/30 transition-all shrink-0"
                      aria-label="Remove tier"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-4 justify-between items-center mb-12">
          <button
            onClick={() => setShowDeleteConfirm(true)}
            disabled={isDeleting || isSaving}
            className="w-full sm:w-auto px-6 py-3 rounded-xl border border-destructive/20 text-destructive bg-destructive/5 hover:bg-destructive/10 font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isDeleting ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> {t('photographer.deleting_session')}</>
            ) : (
              <><Trash2 className="w-4 h-4" /> {t('photographer.delete_session')}</>
            )}
          </button>
          
          <button
            onClick={handleSaveChanges}
            disabled={isSaving || isDeleting || singlePhotoPriceCents <= 0}
            className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-md shadow-slate-900/10"
          >
            {isSaving ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> {t('photographer.saving_changes')}</>
            ) : (
              <><Save className="w-4 h-4" /> {t('photographer.save_changes')}</>
            )}
          </button>
        </div>

      </div>

      {/* Per-photo Custom Price Override Modal */}
      {selectedMediaItem && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 transition-all">
          <div className="bg-card border border-border rounded-3xl p-6 max-w-md w-full mx-4 shadow-2xl relative">
            <h3 className="text-xl font-bold text-foreground mb-1">{t('photographer.per_photo_custom')}</h3>
            <p className="text-sm text-muted-foreground mb-6">{t('photographer.apply_specific_rate')}</p>
            
            {/* Thumbnail preview */}
            <div className="w-full h-40 bg-muted/30 border border-border rounded-2xl overflow-hidden mb-6 flex items-center justify-center">
              {selectedMediaItem.preview_image_path ? (
                <img 
                  src={supabase.storage.from('content-previews').getPublicUrl(selectedMediaItem.preview_image_path).data.publicUrl} 
                  alt="Preview" 
                  className="w-full h-full object-contain"
                />
              ) : (
                <ImageIcon className="w-12 h-12 text-muted-foreground/30" />
              )}
            </div>
            
            {/* Price Option Selection */}
            <div className="space-y-3 mb-6">
              <label className="flex items-start gap-3 cursor-pointer p-3 bg-muted/20 hover:bg-muted/30 border border-border rounded-xl transition-all">
                <input 
                  type="radio" 
                  name="priceMode" 
                  checked={customPriceMode === "session"} 
                  onChange={() => setCustomPriceMode("session")}
                  className="w-4 h-4 text-primary focus:ring-primary/20 mt-1 cursor-pointer"
                />
                <div>
                  <p className="text-sm font-semibold text-foreground">{t('photographer.use_session_price')}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{t('photographer.falls_back_to')} {formatCurrencyValue(singlePhotoPriceCents, currency)}</p>
                </div>
              </label>
              
              <label className="flex items-start gap-3 cursor-pointer p-3 bg-muted/20 hover:bg-muted/30 border border-border rounded-xl transition-all">
                <input 
                  type="radio" 
                  name="priceMode" 
                  checked={customPriceMode === "custom"} 
                  onChange={() => setCustomPriceMode("custom")}
                  className="w-4 h-4 text-primary focus:ring-primary/20 mt-1 cursor-pointer"
                />
                <div className="w-full">
                  <p className="text-sm font-semibold text-foreground mb-2">{t('photographer.set_custom_price')}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{t('photographer.define_unique_override')}</p>
                </div>
              </label>
            </div>
            
            {/* Custom Price Input */}
            {customPriceMode === "custom" && (
              <div className="mb-6">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 font-sans">
                  Custom Price Value
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 h-11 focus-within:ring-2 focus-within:ring-primary/20 transition-all">
                  <span className="text-sm text-muted-foreground font-medium select-none">
                    {currency === "IDR" ? "Rp" : (currency === "JPY" ? "¥" : (currency === "EUR" ? "€" : (currency === "GBP" ? "£" : "$")))}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    className="w-full bg-transparent outline-none text-sm font-semibold text-foreground"
                    value={customPriceCents === 0 ? "" : (customPriceCents / 100).toString()}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setCustomPriceCents(Number.isNaN(val) ? 0 : Math.round(val * 100));
                    }}
                    autoFocus
                  />
                </div>
              </div>
            )}
            
            {/* Actions */}
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setSelectedMediaItem(null)}
                className="px-5 py-2.5 rounded-xl border border-border hover:bg-muted font-bold text-sm transition-colors text-muted-foreground"
              >
                Cancel
              </button>
              <button
                onClick={handleApplyCustomPrice}
                disabled={isSaving || (customPriceMode === "custom" && customPriceCents <= 0)}
                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Apply Price
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 transition-all">
          <div className="bg-card border border-border rounded-3xl p-6 max-w-sm w-full mx-4 shadow-2xl relative">
            <div className="w-12 h-12 bg-destructive/10 rounded-full flex items-center justify-center mb-4 text-destructive mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-center text-foreground mb-1">Delete Session?</h3>
            <p className="text-sm text-muted-foreground text-center mb-6">
              This will permanently delete this session, all uploaded photos, and metadata. This action cannot be undone.
            </p>
            
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="px-5 py-2.5 rounded-xl border border-border hover:bg-muted font-bold text-sm transition-colors text-muted-foreground flex-1"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteSession}
                disabled={isDeleting}
                className="px-5 py-2.5 rounded-xl bg-destructive text-destructive-foreground font-bold text-sm hover:bg-destructive/90 transition-colors flex-1 flex justify-center items-center gap-1.5 shadow-md shadow-destructive/15"
              >
                {isDeleting ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Deleting...</>
                ) : (
                  "Yes, Delete"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}


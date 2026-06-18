import { ArrowLeft, UploadCloud } from "lucide-react";
import { LocationSelector } from "@/components/LocationSelector";
import { DateAndTimeSelectionCard } from "./components/DateAndTimeSelectionCard";
import { MediaUploadCard } from "./components/MediaUploadCard";
import { PricingCard } from "./components/PricingCard";
import { UploadStatusDialog } from "./components/UploadStatusDialog";
import { useUploadSession } from "@/hooks/use-upload-session";
import { useTranslation } from "react-i18next";

export function PhotographerUploadSession() {
  const { t } = useTranslation();
  const {
    navigate,
    selectedSpot,
    setSelectedSpot,
    selectedDateOption,
    setSelectedDateOption,
    timeFrom,
    setTimeFrom,
    timeTo,
    setTimeTo,
    files,
    addFiles,
    removeFile,
    currency,
    setCurrency,
    singlePhotoPriceCents,
    setSinglePhotoPriceCents,
    bundleTiers,
    addBundleTier,
    removeBundleTier,
    updateTier,
    uploadStatus,
    uploadError,
    partialInfo,
    isTimeRangeValid,
    handleUpload,
    resetStatus,
  } = useUploadSession();

  const isOverlayVisible = uploadStatus !== "idle" && uploadStatus !== "uploading";

  return (
    <div className="min-h-screen bg-background pt-5 pb-12 relative">
      <div
        className={`max-w-2xl mx-auto px-4 transition-all duration-300 ${
          isOverlayVisible ? "blur-sm pointer-events-none" : ""
        }`}
      >
        <button
          onClick={() => navigate("/photographer")}
          className="flex items-center text-muted-foreground hover:text-foreground mb-6 font-sans"
        >
          <ArrowLeft className="w-4 h-4 mr-2" /> {t('photographer.back')}
        </button>

        <h1 className="font-sans font-bold text-[26px] text-primary mb-1">{t('photographer.upload_session')}</h1>
        <p className="font-sans text-sm text-muted-foreground mb-6">{t('photographer.share_footage')}</p>

        <LocationSelector selected={selectedSpot} onChange={setSelectedSpot} />

        <DateAndTimeSelectionCard
          selectedDateOption={selectedDateOption}
          timeFrom={timeFrom}
          timeTo={timeTo}
          onDateOptionChange={setSelectedDateOption}
          onTimeFromChange={setTimeFrom}
          onTimeToChange={setTimeTo}
        />

        <MediaUploadCard files={files} onAdd={addFiles} onRemove={removeFile} />

        <PricingCard
          currency={currency}
          onCurrencyChange={setCurrency}
          singlePhotoPriceCents={singlePhotoPriceCents}
          onSinglePhotoPriceChange={setSinglePhotoPriceCents}
          bundleTiers={bundleTiers}
          onAddTier={addBundleTier}
          onRemoveTier={removeBundleTier}
          onTierChange={updateTier}
        />

        <button
          onClick={handleUpload}
          disabled={uploadStatus === "uploading" || !isTimeRangeValid}
          className="w-full bg-primary text-primary-foreground py-4 rounded-[14px] font-sans font-semibold text-base hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {uploadStatus === "uploading" ? (
            <>
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              {t('photographer.uploading')}
            </>
          ) : (
            <>
              <UploadCloud className="w-5 h-5" />
              {t('photographer.upload_session')}
            </>
          )}
        </button>

        {(uploadStatus === "partial" || uploadStatus === "failed") && (
          <p className="font-sans font-medium text-[13px] text-destructive mt-3">
            {uploadStatus === "partial" && partialInfo
              ? `${partialInfo.failed} of ${partialInfo.total} items failed to upload.`
              : uploadError}
          </p>
        )}
      </div>

      {isOverlayVisible && uploadStatus === "success" && (
        <UploadStatusDialog
          kind="success"
          title={t('photographer.upload_complete')}
          subtitle={t('photographer.published')}
          onDismiss={() => navigate("/photographer")}
        />
      )}
      {isOverlayVisible && uploadStatus === "failed" && (
        <UploadStatusDialog
          kind="failed"
          title={t('photographer.upload_failed')}
          subtitle={uploadError}
          onDismiss={resetStatus}
        />
      )}
      {isOverlayVisible && uploadStatus === "partial" && partialInfo && (
        <UploadStatusDialog
          kind="partial"
          title={t('photographer.some_items_failed')}
          subtitle={`${partialInfo.failed} of ${partialInfo.total} items failed to upload.`}
          onDismiss={resetStatus}
        />
      )}
    </div>
  );
}

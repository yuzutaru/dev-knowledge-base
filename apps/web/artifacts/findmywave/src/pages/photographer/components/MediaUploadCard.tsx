import { useDropzone } from "react-dropzone";
import { useCallback } from "react";
import { Image as ImageIcon, UploadCloud, X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface MediaUploadCardProps {
  files: File[];
  onAdd: (files: File[]) => void;
  onRemove: (index: number) => void;
}

export function MediaUploadCard({ files, onAdd, onRemove }: MediaUploadCardProps) {
  const { t } = useTranslation();
  const onDrop = useCallback((accepted: File[]) => onAdd(accepted), [onAdd]);
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/*": [], "video/*": [] },
  });

  return (
    <div className="bg-card border border-border rounded-2xl p-4 mb-5">
      <div className="flex items-center gap-2 mb-4">
        <ImageIcon className="w-5 h-5 text-foreground" />
        <h2 className="font-sans font-bold text-lg text-foreground">{t('photographer.upload_files')}</h2>
      </div>

      {files.length === 0 ? (
        <div
          {...getRootProps()}
          className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 cursor-pointer transition-colors ${
            isDragActive ? "border-primary bg-primary/5" : "border-muted-foreground/40 bg-muted/30 hover:bg-muted/50"
          }`}
        >
          <input {...getInputProps()} />
          <div className="w-14 h-14 rounded-full bg-card flex items-center justify-center border border-border">
            <UploadCloud className="w-7 h-7 text-muted-foreground" />
          </div>
          <p className="font-sans font-bold text-base text-foreground">{t('photographer.tap_upload')}</p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {files.map((file, i) => (
            <div
              key={i}
              className="relative w-16 h-16 rounded-lg overflow-hidden bg-muted border border-border flex items-center justify-center"
            >
              {file.type.startsWith("image/") ? (
                <img
                  src={URL.createObjectURL(file)}
                  alt={file.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[10px] text-muted-foreground px-1 text-center break-all">
                  {file.name.substring(0, 10)}
                </span>
              )}
              <button
                onClick={() => onRemove(i)}
                className="absolute top-0.5 right-0.5 bg-black/60 text-white rounded-full p-0.5 hover:bg-black/80"
                aria-label="Remove"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
          <button
            {...getRootProps()}
            className="w-16 h-16 rounded-lg bg-muted border border-dashed border-muted-foreground/40 flex items-center justify-center hover:bg-muted/70"
          >
            <input {...getInputProps()} />
            <span className="text-2xl text-muted-foreground leading-none">+</span>
          </button>
        </div>
      )}
    </div>
  );
}

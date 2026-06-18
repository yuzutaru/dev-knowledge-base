import { DollarSign, Plus, Trash2, ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";

export interface BundleTier {
  id: string;
  count: number;
  price: number; // cents
}

interface PricingCardProps {
  currency: string;
  onCurrencyChange: (currency: string) => void;
  singlePhotoPriceCents: number;
  onSinglePhotoPriceChange: (cents: number) => void;
  bundleTiers: BundleTier[];
  onAddTier: () => void;
  onRemoveTier: (id: string) => void;
  onTierChange: (id: string, patch: Partial<Omit<BundleTier, "id">>) => void;
}

const CURRENCIES = [
  { code: "USD", label: "USD — US Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "AUD", label: "AUD — Australian Dollar" },
  { code: "IDR", label: "IDR — Indonesian Rupiah" },
  { code: "JPY", label: "JPY — Japanese Yen" },
];

export function PricingCard({
  currency,
  onCurrencyChange,
  singlePhotoPriceCents,
  onSinglePhotoPriceChange,
  bundleTiers,
  onAddTier,
  onRemoveTier,
  onTierChange,
}: PricingCardProps) {
  const { t } = useTranslation();
  const currencySymbol = currency.charAt(0) === "I" ? "Rp" : currency.charAt(0) === "J" ? "¥" : "$";
  // Actually, I'll just use a simple mapping or just the character as per plan
  const symbol = currency === "IDR" ? "Rp" : (currency === "JPY" ? "¥" : (currency === "EUR" ? "€" : (currency === "GBP" ? "£" : "$")));

  return (
    <div className="bg-card border border-border rounded-2xl p-4 mb-6">
      <div className="flex items-center gap-2 mb-1">
        <DollarSign className="w-5 h-5 text-foreground" />
        <h2 className="font-sans font-bold text-lg text-foreground">{t('photographer.pricing')}</h2>
      </div>
      <p className="font-sans text-[13px] text-muted-foreground mb-4">{t('photographer.set_prices')}</p>

      {/* Currency */}
      <label className="block font-sans font-semibold text-[11px] tracking-wide text-muted-foreground mb-2">
        {t('photographer.currency')}
      </label>
      <div className="relative mb-5">
        <select
          className="w-full h-10 rounded-lg border border-border bg-background px-3 font-sans text-sm appearance-none outline-none focus:ring-2 focus:ring-primary/20"
          value={currency}
          onChange={(e) => onCurrencyChange(e.target.value)}
        >
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
        <ChevronDown className="absolute right-3 top-3 w-4 h-4 text-muted-foreground pointer-events-none" />
      </div>

      {/* Single photo price */}
      <label className="block font-sans font-semibold text-[11px] tracking-wide text-muted-foreground mb-2">
        {t('photographer.price_single_photo')}
      </label>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2.5 mb-5">
        <span className="font-sans text-sm text-muted-foreground">{symbol}</span>
        <input
          type="number"
          step="0.01"
          min="0"
          placeholder="0.00"
          className="w-full bg-transparent outline-none font-sans text-sm"
          value={singlePhotoPriceCents === 0 ? "" : (singlePhotoPriceCents / 100).toString()}
          onChange={(e) => {
            const dollars = parseFloat(e.target.value);
            onSinglePhotoPriceChange(Number.isNaN(dollars) ? 0 : Math.round(dollars * 100));
          }}
        />
      </div>

      {/* Bundle deals */}
      <div className="flex justify-between items-center mb-2">
        <label className="font-sans font-semibold text-[11px] tracking-wide text-muted-foreground">
          {t('photographer.bundle_deals')}
        </label>
        <button
          onClick={onAddTier}
          disabled={bundleTiers.length >= 3}
          className="flex items-center gap-1 text-primary font-sans font-semibold text-xs disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          {t('photographer.add_tier')}
        </button>
      </div>

      <div className="space-y-2">
        {bundleTiers.map((tier) => (
          <div key={tier.id} className="flex gap-2 items-center">
            <div className="flex items-center gap-1.5 bg-muted rounded-lg px-3 py-1.5">
              <span className="font-sans font-semibold text-[13px] text-foreground">{t('photographer.buy')}</span>
              <input
                type="number"
                min="1"
                className="w-12 bg-transparent outline-none font-sans font-bold text-sm"
                value={tier.count}
                onChange={(e) => onTierChange(tier.id, { count: parseInt(e.target.value) || 0 })}
              />
            </div>
            <div className="flex flex-1 items-center gap-1.5 bg-muted rounded-lg px-3 py-1.5">
              <span className="font-sans text-[13px] text-muted-foreground">{t('photographer.for')}</span>
              <span className="font-sans text-[13px] text-muted-foreground">{symbol}</span>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                className="w-full bg-transparent outline-none font-sans text-[13px]"
                value={tier.price === 0 ? "" : (tier.price / 100).toString()}
                onChange={(e) => {
                  const dollars = parseFloat(e.target.value);
                  onTierChange(tier.id, {
                    price: Number.isNaN(dollars) ? 0 : Math.round(dollars * 100),
                  });
                }}
              />
            </div>
            <button
              onClick={() => onRemoveTier(tier.id)}
              className="text-muted-foreground hover:text-destructive p-2"
              aria-label="Remove tier"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

import { Calendar, ChevronDown } from "lucide-react";
import { type SessionDateOption } from "@/hooks/use-upload-session";
import { useTranslation } from "react-i18next";

interface Props {
  selectedDateOption: SessionDateOption;
  timeFrom: string;
  timeTo: string;
  onDateOptionChange: (opt: SessionDateOption) => void;
  onTimeFromChange: (time: string) => void;
  onTimeToChange: (time: string) => void;
}

const timeOptions = [
  "Any",
  "5am", "6am", "7am", "8am", "9am", "10am", "11am", "12pm",
  "1pm", "2pm", "3pm", "4pm", "5pm", "6pm", "7pm", "8pm"
];

const getHourValue = (timeStr: string) => {
  if (timeStr === "Any") return -1;
  const match = timeStr.match(/^(\d+)(am|pm)$/);
  if (!match) return -1;
  let hour = parseInt(match[1], 10);
  const ampm = match[2];
  if (ampm === "pm" && hour !== 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;
  return hour;
};

export function DateAndTimeSelectionCard({
  selectedDateOption,
  timeFrom,
  timeTo,
  onDateOptionChange,
  onTimeFromChange,
  onTimeToChange,
}: Props) {
  const { t } = useTranslation();
  const getDayOptions = () => {
    const options: { label: string; subtitle?: string; option: SessionDateOption }[] = [
      { label: "Last 3 Days", option: { kind: "last3" } },
    ];

    const today = new Date();
    options.push({
      label: "Today",
      subtitle: today.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
      option: { kind: "specific", date: today.toISOString().split("T")[0] },
    });

    for (let i = 1; i <= 4; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      options.push({
        label: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        subtitle: date.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase(),
        option: { kind: "specific", date: date.toISOString().split("T")[0] },
      });
    }

    return options;
  };

  const dayOptions = getDayOptions();
  const isTimeRangeValid =
    timeFrom === "Any" ||
    timeTo === "Any" ||
    getHourValue(timeFrom) < getHourValue(timeTo);

  return (
    <div className="bg-card border border-border rounded-2xl p-4 mb-5">
      <div className="flex items-center gap-2 mb-3">
        <Calendar className="w-5 h-5 text-foreground" />
        <h2 className="font-sans font-bold text-lg text-foreground">{t('photographer.when_shot')}</h2>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 mb-4 scrollbar-hide">
        {dayOptions.map((opt, i) => {
          const isSelected =
            (opt.option.kind === "last3" && selectedDateOption.kind === "last3") ||
            (opt.option.kind === "specific" &&
              selectedDateOption.kind === "specific" &&
              opt.option.date === selectedDateOption.date);

          return (
            <button
              key={i}
              onClick={() => onDateOptionChange(opt.option)}
              className={`flex-shrink-0 flex flex-col items-center justify-center min-w-[100px] px-4 py-2 rounded-xl border transition-all ${
                isSelected
                  ? "bg-primary border-primary text-primary-foreground"
                  : "bg-card border-border text-foreground hover:bg-accent"
              }`}
            >
              {opt.subtitle && (
                <span
                  className={`font-sans font-medium text-[11px] ${
                    isSelected ? "opacity-70" : "text-muted-foreground"
                  }`}
                >
                  {opt.subtitle}
                </span>
              )}
              <span className="font-sans font-bold text-[13px]">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Time Range Selectors */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {/* From Pill */}
        <div className="flex items-center bg-muted/20 dark:bg-muted/40 border border-border/50 rounded-full px-4 py-2 hover:border-border transition-all">
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider mr-2">{t('photographer.from')}</span>
          <div className="relative">
            <select
              value={timeFrom}
              onChange={(e) => onTimeFromChange(e.target.value)}
              className="bg-transparent border-none text-sm font-semibold text-foreground focus:outline-none appearance-none cursor-pointer pr-5"
            >
              {timeOptions.map((opt) => (
                <option key={opt} value={opt} className="bg-white dark:bg-card text-foreground">{opt}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center text-muted-foreground">
              <ChevronDown className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        {/* Separator */}
        <span className="text-muted-foreground/60 font-semibold text-sm">{t('photographer.to')}</span>

        {/* To Pill */}
        <div className="flex items-center bg-muted/20 dark:bg-muted/40 border border-border/50 rounded-full px-4 py-2 hover:border-border transition-all">
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider mr-2">{t('photographer.to')}</span>
          <div className="relative">
            <select
              value={timeTo}
              onChange={(e) => onTimeToChange(e.target.value)}
              className="bg-transparent border-none text-sm font-semibold text-foreground focus:outline-none appearance-none cursor-pointer pr-5"
            >
              {timeOptions.map((opt) => (
                <option key={opt} value={opt} className="bg-white dark:bg-card text-foreground">{opt}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center text-muted-foreground">
              <ChevronDown className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>

        {/* Clear Button */}
        {(timeFrom !== "Any" || timeTo !== "Any") && (
          <button
            onClick={() => {
              onTimeFromChange("Any");
              onTimeToChange("Any");
            }}
            className="text-xs font-bold text-destructive hover:text-destructive/80 transition-colors ml-1 px-3 py-2 hover:bg-destructive/10 rounded-full"
          >
            {t('photographer.clear')}
          </button>
        )}
      </div>

      {!isTimeRangeValid && (
        <p className="text-xs font-semibold text-destructive mt-2.5 ml-1 flex items-center gap-1">
          {t('photographer.time_warning')}
        </p>
      )}
    </div>
  );
}

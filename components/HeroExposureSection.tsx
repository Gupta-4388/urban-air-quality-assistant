"use client";

import { Cigarette, Clock, MapPin, ShieldAlert, Sun } from "lucide-react";
import type { AqiApiResponse, CpcbCategory } from "@/app/api/aqi/route";

interface HeroExposureSectionProps {
  aqiData: AqiApiResponse | null;
  isLoading: boolean;
}

const CPCB_THEME: Record<
  CpcbCategory,
  {
    badge: string;
    cardBg: string;
    accentText: string;
    border: string;
    barColor: string;
  }
> = {
  Good: {
    badge: "bg-emerald-600 text-white",
    cardBg: "bg-gradient-to-br from-emerald-50 to-white",
    accentText: "text-emerald-700",
    border: "border-emerald-200",
    barColor: "bg-emerald-500",
  },
  Satisfactory: {
    badge: "bg-lime-600 text-white",
    cardBg: "bg-gradient-to-br from-lime-50 to-white",
    accentText: "text-lime-700",
    border: "border-lime-200",
    barColor: "bg-lime-500",
  },
  Moderate: {
    badge: "bg-amber-500 text-white",
    cardBg: "bg-gradient-to-br from-amber-50 to-white",
    accentText: "text-amber-700",
    border: "border-amber-200",
    barColor: "bg-amber-500",
  },
  Poor: {
    badge: "bg-orange-600 text-white",
    cardBg: "bg-gradient-to-br from-orange-50 to-white",
    accentText: "text-orange-700",
    border: "border-orange-200",
    barColor: "bg-orange-500",
  },
  "Very Poor": {
    badge: "bg-red-600 text-white",
    cardBg: "bg-gradient-to-br from-red-50 to-white",
    accentText: "text-red-700",
    border: "border-red-200",
    barColor: "bg-red-500",
  },
  Severe: {
    badge: "bg-rose-700 text-white",
    cardBg: "bg-gradient-to-br from-rose-50 via-red-50/40 to-white",
    accentText: "text-rose-800",
    border: "border-rose-300",
    barColor: "bg-rose-600",
  },
};

function getSparkBarColor(pm25: number, isBestWindow: boolean): string {
  if (isBestWindow) {
    return "bg-teal-500 ring-2 ring-teal-300";
  }
  if (pm25 <= 60) return "bg-lime-500";
  if (pm25 <= 120) return "bg-amber-500";
  if (pm25 <= 250) return "bg-orange-500";
  return "bg-rose-600";
}

function HeroSkeleton() {
  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="h-60 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="h-4 w-32 rounded bg-slate-200" />
          <div className="mt-4 h-10 w-28 rounded bg-slate-200" />
          <div className="mt-4 h-3 w-full rounded bg-slate-100" />
          <div className="mt-2 h-3 w-4/5 rounded bg-slate-100" />
          <div className="mt-6 h-16 w-full rounded-xl bg-slate-100" />
        </div>
      ))}
    </section>
  );
}

export default function HeroExposureSection({
  aqiData,
  isLoading,
}: HeroExposureSectionProps) {
  if (isLoading && !aqiData) {
    return <HeroSkeleton />;
  }

  if (!aqiData) {
    return null;
  }

  const { location, current, hourlyForecast, bestVentilationWindow, impactMetrics } =
    aqiData;
  const theme = CPCB_THEME[current.cpcbCategory];
  const maxHourlyPm25 = Math.max(
    ...hourlyForecast.map((point) => point.pm25),
    10
  );

  // Determine the two hourly slots inside bestVentilationWindow
  const bestStartHour = Number.parseInt(
    bestVentilationWindow.startTime.slice(11, 13),
    10
  );
  const filledCigaretteSegments = Math.min(
    12,
    Math.max(1, Math.round(impactMetrics.cigarettesPerDay))
  );

  return (
    <section aria-label="Live air quality overview" className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {/* Card 1: Indian CPCB Status */}
      <div
        className={`relative overflow-hidden rounded-2xl border p-5 shadow-xs ${theme.cardBg} ${theme.border}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <MapPin className="h-3.5 w-3.5 text-slate-500" />
              {location.name}
              {location.state ? `, ${location.state}` : ""}
            </p>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-4xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                {current.pm25}
              </span>
              <span className="text-sm font-medium text-slate-600">
                µg/m³ PM2.5
              </span>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold shadow-xs ${theme.badge}`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            {current.cpcbCategory}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-slate-200/80 bg-white/85 p-3 text-center">
          <div>
            <p className="text-[11px] font-medium text-slate-500">CPCB Est.</p>
            <p className={`mt-0.5 text-base font-bold tabular-nums ${theme.accentText}`}>
              {current.cpcbSubIndex}
            </p>
          </div>
          <div className="border-x border-slate-200">
            <p className="text-[11px] font-medium text-slate-500">US AQI</p>
            <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {current.usAqi}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">PM10</p>
            <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
              {current.pm10}
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Updated {current.time.replace("T", " ")} ({location.timezone})
        </p>
      </div>

      {/* Card 2: Cigarette-Equivalent Exposure Meter */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <Cigarette className="h-4 w-4 text-rose-600" />
              Cigarette-Equivalent Meter
            </p>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              Berkeley Earth (22 µg/m³ = 1)
            </span>
          </div>

          <div className="mt-3 flex items-baseline gap-4">
            <div>
              <span className="text-4xl font-extrabold tracking-tight text-rose-700 tabular-nums">
                {impactMetrics.cigarettesPerDay}
              </span>
              <span className="ml-1.5 text-sm font-semibold text-slate-700">
                / day
              </span>
            </div>
            <div className="border-l border-slate-200 pl-4">
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {impactMetrics.weeklyCigarettes}
              </span>
              <span className="ml-1 text-xs font-medium text-slate-500">
                / week
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>Daily passive smoke load</span>
            <span>{impactMetrics.cigarettesPerDay} cig/day</span>
          </div>
          <div
            className="grid grid-cols-12 gap-1"
            role="img"
            aria-label={`Equivalent to ${impactMetrics.cigarettesPerDay} cigarettes per day`}
          >
            {Array.from({ length: 12 }).map((_, index) => (
              <div
                key={index}
                className={`h-3 rounded-sm transition-colors ${
                  index < filledCigaretteSegments
                    ? "bg-rose-600"
                    : "bg-slate-100"
                }`}
              />
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600">
            Breathing {location.name}&rsquo;s air for 24 hours without protection
            delivers roughly{" "}
            <strong className="font-semibold text-slate-900">
              {impactMetrics.cigarettesPerDay} cigarettes&rsquo; worth
            </strong>{" "}
            of fine particulate stress.
          </p>
        </div>
      </div>

      {/* Card 3: Safest Daytime Ventilation Window & 24h Sparkline */}
      <div className="flex flex-col justify-between rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/70 to-white p-5 shadow-xs">
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-teal-800 uppercase">
              <Sun className="h-4 w-4 text-teal-600" />
              Cleanest Ventilation Window
            </p>
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
              <Clock className="h-3 w-3" />
              2-hr slot
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xl font-extrabold tracking-tight text-slate-900">
              {bestVentilationWindow.startLabel} – {bestVentilationWindow.endLabel}
            </p>
            <span className="text-xs font-semibold text-teal-700 tabular-nums">
              {bestVentilationWindow.averagePm25} µg/m³ avg
            </span>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {bestVentilationWindow.note}
          </p>
        </div>

        {/* 24-Hour PM2.5 Trend Sparkline */}
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500">
            <span>Next 24h PM2.5 trend</span>
            <span className="text-teal-700">Teal = safest window</span>
          </div>
          <div className="flex h-16 items-end gap-0.5 rounded-xl border border-slate-200/80 bg-white p-2">
            {hourlyForecast.slice(0, 24).map((point) => {
              const pointHour = Number.parseInt(point.time.slice(11, 13), 10);
              const isBestWindow =
                pointHour === bestStartHour || pointHour === bestStartHour + 1;
              const heightPct = Math.max(
                14,
                Math.round((point.pm25 / maxHourlyPm25) * 100)
              );

              return (
                <div
                  key={point.time}
                  title={`${point.hourLabel}: ${point.pm25} µg/m³`}
                  className="group relative flex h-full flex-1 items-end"
                >
                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full rounded-t-sm transition-opacity group-hover:opacity-80 ${getSparkBarColor(
                      point.pm25,
                      isBestWindow
                    )}`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-400">
            <span>{hourlyForecast[0]?.hourLabel ?? "Now"}</span>
            <span>
              {hourlyForecast[Math.floor(hourlyForecast.length / 2)]?.hourLabel ??
                "+12h"}
            </span>
            <span>
              {hourlyForecast[hourlyForecast.length - 1]?.hourLabel ?? "+24h"}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

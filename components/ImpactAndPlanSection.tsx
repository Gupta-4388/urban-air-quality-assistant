"use client";

import {
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Info,
  Leaf,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { ActionPlanResponse } from "@/app/api/plan/route";
import {
  calculateSelectedImpact,
  HOUSEHOLD_ACTION_CATALOG,
  type ActionId,
} from "@/lib/impact";

interface ImpactAndPlanSectionProps {
  pm25: number | null;
  planData: ActionPlanResponse | null;
  isPlanLoading: boolean;
  selectedActionIds: ActionId[];
  checkedCardIds: string[];
  onToggleActionId: (actionId: ActionId) => void;
  onToggleCard: (cardId: string, mappedActionId: ActionId | null) => void;
  onResetAll: () => void;
}

const COST_BADGE_STYLE: Record<"Free" | "Low" | "Moderate", string> = {
  Free: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  Low: "bg-sky-50 text-sky-700 ring-sky-600/20",
  Moderate: "bg-amber-50 text-amber-800 ring-amber-600/20",
};

export function resolveActionIdForCard(
  impactTag: string,
  combinedText: string
): ActionId | null {
  const haystack = `${impactTag} ${combinedText}`.toLowerCase();

  if (
    haystack.includes("hepa-purifier") ||
    haystack.includes("hepa") ||
    haystack.includes("purifier") ||
    haystack.includes("diy box")
  ) {
    return "hepa-purifier";
  }
  if (
    haystack.includes("n95-mask") ||
    haystack.includes("n95") ||
    haystack.includes("kn95") ||
    haystack.includes("mask")
  ) {
    return "n95-mask";
  }
  if (
    haystack.includes("smart-ventilation") ||
    haystack.includes("ventilat") ||
    haystack.includes("draft") ||
    haystack.includes("weatherstrip") ||
    haystack.includes("seal")
  ) {
    return "smart-ventilation";
  }
  if (
    haystack.includes("wet-mop-exhaust") ||
    haystack.includes("pocha") ||
    haystack.includes("mop") ||
    haystack.includes("exhaust") ||
    haystack.includes("tadka") ||
    haystack.includes("sweeping")
  ) {
    return "wet-mop-exhaust";
  }
  if (
    haystack.includes("clean-commute") ||
    haystack.includes("metro") ||
    haystack.includes("transit") ||
    haystack.includes("commute") ||
    haystack.includes("rickshaw") ||
    haystack.includes("carpool")
  ) {
    return "clean-commute";
  }
  if (
    haystack.includes("avoid-burning-induction") ||
    haystack.includes("induction") ||
    haystack.includes("agarbatti") ||
    haystack.includes("dhoop") ||
    haystack.includes("burning") ||
    haystack.includes("coil") ||
    haystack.includes("compost")
  ) {
    return "avoid-burning-induction";
  }
  return null;
}

function PlanSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
          />
        ))}
      </div>
    </div>
  );
}

export default function ImpactAndPlanSection({
  pm25,
  planData,
  isPlanLoading,
  selectedActionIds,
  checkedCardIds,
  onToggleActionId,
  onToggleCard,
  onResetAll,
}: ImpactAndPlanSectionProps) {
  const effectivePm25 = pm25 ?? 0;
  const summary = calculateSelectedImpact(effectivePm25, selectedActionIds);

  return (
    <div className="space-y-6">
      {/* Sticky Live Household Impact Tracker */}
      <section
        aria-label="Live household impact tracker"
        className="sticky top-3 z-20 rounded-2xl border border-teal-300/80 bg-white/95 p-4 shadow-md backdrop-blur sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">
                Live Household Impact Tracker
              </h2>
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
                {selectedActionIds.length} / {HOUSEHOLD_ACTION_CATALOG.length} habits active
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Check habits below or toggle plan cards to see deterministic exposure &amp; CO₂ savings.
            </p>
          </div>

          {selectedActionIds.length > 0 && (
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 sm:self-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Tracker
            </button>
          )}
        </div>

        {/* 3 Real-Time Impact KPIs */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-3">
            <p className="text-xs font-medium text-teal-800">
              Smog Exposure Reduced
            </p>
            <p className="mt-1 text-2xl font-extrabold text-teal-900 tabular-nums">
              {summary.totalExposureReductionPct}%
            </p>
            <p className="text-[11px] text-teal-700 tabular-nums">
              Effective PM2.5: {summary.effectivePm25} µg/m³
            </p>
          </div>

          <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3">
            <p className="text-xs font-medium text-rose-800">
              Cigarette-Equivalents Avoided/Day
            </p>
            <p className="mt-1 text-2xl font-extrabold text-rose-900 tabular-nums">
              {summary.cigarettesSavedPerDay}
            </p>
            <p className="text-[11px] text-rose-700 tabular-nums">
              Remaining: {summary.remainingCigarettesPerDay} cig/day
            </p>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
            <p className="text-xs font-medium text-emerald-800">
              Daily CO₂ Saved
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-900 tabular-nums">
              {summary.co2SavedKgPerDay} kg
            </p>
            <p className="text-[11px] text-emerald-700">
              ~{(summary.co2SavedKgPerDay * 30).toFixed(1)} kg CO₂ / month
            </p>
          </div>
        </div>

        {/* Interactive Habit Chips (Deterministic Action Catalog) */}
        <div className="mt-3.5 flex flex-wrap gap-2">
          {HOUSEHOLD_ACTION_CATALOG.map((action) => {
            const isSelected = selectedActionIds.includes(action.id);
            return (
              <button
                key={action.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onToggleActionId(action.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  isSelected
                    ? "border-teal-600 bg-teal-600 text-white shadow-xs"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-300 hover:bg-teal-50/50"
                }`}
              >
                {isSelected ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Circle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
                <span>{action.title}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    isSelected
                      ? "bg-teal-700/80 text-white"
                      : "bg-white text-slate-600"
                  }`}
                >
                  -{action.exposureReductionPct}%
                  {action.co2SavedKgPerDay > 0
                    ? ` · ${action.co2SavedKgPerDay}kg`
                    : ""}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tailored Plan Content */}
      {isPlanLoading && <PlanSkeleton />}

      {!isPlanLoading && planData && (
        <>
          {/* Headline & AI Impact Explanation Banner */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-teal-600" />
                <span className="text-xs font-bold tracking-wide text-teal-700 uppercase">
                  Tailored Household Brief
                </span>
              </div>
              {planData.meta && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  {planData.meta.source === "gemini"
                    ? `AI Plan (${planData.meta.modelUsed ?? "Gemini"})`
                    : "Deterministic Baseline Plan"}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900 sm:text-xl">
              {planData.headline}
            </h2>
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
              <p>{planData.impactExplanation}</p>
            </div>
          </section>

          {/* 1. Low-Emission Daily Routine (4 time-blocked cards) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Clock className="h-4 w-4 text-teal-600" />
                Low-Emission Daily Routine
              </h3>
              <span className="text-xs text-slate-500">
                Click cards to check off &amp; update tracker
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {planData.dailyRoutine.map((item) => {
                const isChecked = checkedCardIds.includes(item.id);
                const mappedActionId = resolveActionIdForCard(
                  item.impactTag,
                  `${item.title} ${item.action}`
                );
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={isChecked}
                    onClick={() => onToggleCard(item.id, mappedActionId)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      isChecked
                        ? "border-teal-500 bg-teal-50/50 ring-1 ring-teal-500/30"
                        : "border-slate-200 bg-white hover:border-teal-300"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                          {item.timeWindow}
                        </span>
                        {isChecked ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" />
                        ) : (
                          <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                        )}
                      </div>
                      <h4 className="mt-3 text-sm font-bold text-slate-900">
                        {item.title}
                      </h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                        {item.action}
                      </p>
                    </div>
                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5">
                      <p className="text-xs text-slate-500">{item.reason}</p>
                      <span className="inline-block rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700">
                        {item.impactTag}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Indoor Air Quality (IAQ) Hacks (4 cards) */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Wrench className="h-4 w-4 text-teal-600" />
              Indoor Air Quality (IAQ) Hacks
            </h3>
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {planData.indoorHacks.map((hack) => {
                const isChecked = checkedCardIds.includes(hack.id);
                const mappedActionId = resolveActionIdForCard(
                  hack.impactTag,
                  `${hack.title} ${hack.howTo}`
                );
                const costStyle =
                  COST_BADGE_STYLE[hack.costLevel] ?? COST_BADGE_STYLE.Low;

                return (
                  <button
                    key={hack.id}
                    type="button"
                    aria-pressed={isChecked}
                    onClick={() => onToggleCard(hack.id, mappedActionId)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      isChecked
                        ? "border-teal-500 bg-teal-50/50 ring-1 ring-teal-500/30"
                        : "border-slate-200 bg-white hover:border-teal-300"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${costStyle}`}
                        >
                          {hack.costLevel} Cost
                        </span>
                        {isChecked ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-600" />
                        ) : (
                          <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                        )}
                      </div>
                      <h4 className="mt-3 text-sm font-bold text-slate-900">
                        {hack.title}
                      </h4>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                        {hack.howTo}
                      </p>
                    </div>
                    <div className="mt-3 border-t border-slate-100 pt-2.5">
                      <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {hack.impactTag}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Sustainable Alternatives (3 swap cards) */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Leaf className="h-4 w-4 text-emerald-600" />
              Sustainable Alternatives
            </h3>
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
              {planData.sustainableAlternatives.map((swap) => {
                const isChecked = checkedCardIds.includes(swap.id);
                const mappedActionId = resolveActionIdForCard(
                  swap.impactTag,
                  `${swap.currentHabit} ${swap.sustainableSwap}`
                );

                return (
                  <button
                    key={swap.id}
                    type="button"
                    aria-pressed={isChecked}
                    onClick={() => onToggleCard(swap.id, mappedActionId)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                      isChecked
                        ? "border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/30"
                        : "border-slate-200 bg-white hover:border-emerald-300"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          {swap.impactTag}
                        </span>
                        {isChecked ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                        )}
                      </div>
                      <p className="mt-3 text-xs font-medium text-slate-400 line-through">
                        {swap.currentHabit}
                      </p>
                      <h4 className="mt-1 text-sm font-bold text-slate-900">
                        {swap.sustainableSwap}
                      </h4>
                    </div>
                    <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs leading-relaxed text-slate-600">
                      {swap.communityBenefit}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

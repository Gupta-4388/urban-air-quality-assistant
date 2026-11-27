export type ActionId =
  | "hepa-purifier"
  | "smart-ventilation"
  | "wet-mop-exhaust"
  | "n95-mask"
  | "clean-commute"
  | "avoid-burning-induction";

export type ActionCategory =
  | "Indoor Air"
  | "Ventilation"
  | "Household"
  | "Outdoor Protection"
  | "Commute"
  | "Source Reduction";

export interface ActionDefinition {
  id: ActionId;
  title: string;
  category: ActionCategory;
  description: string;
  exposureReductionPct: number;
  co2SavedKgPerDay: number;
}

export interface ActionImpact extends ActionDefinition {
  cigarettesSavedPerDay: number;
}

export interface ImpactMetrics {
  pm25: number;
  cigarettesPerDay: number;
  weeklyCigarettes: number;
  actionImpacts: ActionImpact[];
}

export interface SelectedImpactSummary {
  selectedActionIds: ActionId[];
  totalExposureReductionPct: number;
  remainingExposureFactor: number;
  effectivePm25: number;
  cigarettesSavedPerDay: number;
  remainingCigarettesPerDay: number;
  co2SavedKgPerDay: number;
}

const BERKELEY_EARTH_PM25_PER_CIGARETTE = 22;

export const HOUSEHOLD_ACTION_CATALOG: readonly ActionDefinition[] = [
  {
    id: "hepa-purifier",
    title: "Run bedroom HEPA purifier overnight",
    category: "Indoor Air",
    description:
      "Keep doors shut and run a True HEPA (H13) purifier on sleep/medium mode for 8–10 hours overnight.",
    exposureReductionPct: 35,
    co2SavedKgPerDay: 0,
  },
  {
    id: "smart-ventilation",
    title: "Ventilate only in cleanest midday window + seal drafts",
    category: "Ventilation",
    description:
      "Open windows briefly only during the lowest-PM2.5 midday slot and seal door/window gaps with weatherstripping.",
    exposureReductionPct: 18,
    co2SavedKgPerDay: 0.2,
  },
  {
    id: "wet-mop-exhaust",
    title: "Wet mop floors + run kitchen exhaust while cooking",
    category: "Household",
    description:
      "Replace dry sweeping with damp mopping to prevent dust resuspension and vent frying/tadka fumes outdoors.",
    exposureReductionPct: 12,
    co2SavedKgPerDay: 0,
  },
  {
    id: "n95-mask",
    title: "Wear snug N95/KN95 mask outdoors during peak smog",
    category: "Outdoor Protection",
    description:
      "Use a properly fitted, nose-pin-sealed N95/KN95 respirator for morning and evening outdoor exposure.",
    exposureReductionPct: 30,
    co2SavedKgPerDay: 0,
  },
  {
    id: "clean-commute",
    title: "Shift daily commute to Metro/transit or WFH",
    category: "Commute",
    description:
      "Swap petrol car or two-wheeler trips for Metro, electric bus, or work-from-home to cut roadside exposure and tailpipe emissions.",
    exposureReductionPct: 15,
    co2SavedKgPerDay: 2.4,
  },
  {
    id: "avoid-burning-induction",
    title: "Avoid open burning + use induction for quick cooking",
    category: "Source Reduction",
    description:
      "Never burn garden leaves/trash and shift short cooking bursts or water boiling from LPG/biomass to electric induction.",
    exposureReductionPct: 10,
    co2SavedKgPerDay: 0.9,
  },
] as const;

const ACTION_BY_ID = new Map<ActionId, ActionDefinition>(
  HOUSEHOLD_ACTION_CATALOG.map((action) => [action.id, action])
);

function sanitizePm25(pm25: number): number {
  if (!Number.isFinite(pm25) || pm25 < 0) {
    return 0;
  }
  return pm25;
}

function roundOneDecimal(value: number): number {
  return Number(value.toFixed(1));
}

/**
 * Computes deterministic Berkeley Earth cigarette equivalence and per-action impacts.
 */
export function calculateImpactMetrics(pm25: number): ImpactMetrics {
  const safePm25 = sanitizePm25(pm25);
  const rawDailyCigarettes = safePm25 / BERKELEY_EARTH_PM25_PER_CIGARETTE;

  const cigarettesPerDay = roundOneDecimal(rawDailyCigarettes);
  const weeklyCigarettes = roundOneDecimal(rawDailyCigarettes * 7);

  const actionImpacts: ActionImpact[] = HOUSEHOLD_ACTION_CATALOG.map((action) => ({
    ...action,
    cigarettesSavedPerDay: roundOneDecimal(
      rawDailyCigarettes * (action.exposureReductionPct / 100)
    ),
  }));

  return {
    pm25: roundOneDecimal(safePm25),
    cigarettesPerDay,
    weeklyCigarettes,
    actionImpacts,
  };
}

/**
 * Dynamically recalculates combined exposure reduction (multiplicative compounding)
 * and CO2 saved for a user-selected subset of action IDs.
 */
export function calculateSelectedImpact(
  pm25: number,
  selectedActionIds: string[]
): SelectedImpactSummary {
  const safePm25 = sanitizePm25(pm25);
  const rawDailyCigarettes = safePm25 / BERKELEY_EARTH_PM25_PER_CIGARETTE;

  const uniqueValidIds: ActionId[] = [];
  const seen = new Set<ActionId>();

  for (const id of selectedActionIds) {
    if (ACTION_BY_ID.has(id as ActionId) && !seen.has(id as ActionId)) {
      const typedId = id as ActionId;
      seen.add(typedId);
      uniqueValidIds.push(typedId);
    }
  }

  let remainingExposureFactor = 1;
  let co2Sum = 0;

  for (const id of uniqueValidIds) {
    const action = ACTION_BY_ID.get(id)!;
    remainingExposureFactor *= 1 - action.exposureReductionPct / 100;
    co2Sum += action.co2SavedKgPerDay;
  }

  const reductionFraction = 1 - remainingExposureFactor;
  const effectivePm25 = roundOneDecimal(safePm25 * remainingExposureFactor);

  return {
    selectedActionIds: uniqueValidIds,
    totalExposureReductionPct: roundOneDecimal(reductionFraction * 100),
    remainingExposureFactor: Number(remainingExposureFactor.toFixed(4)),
    effectivePm25,
    cigarettesSavedPerDay: roundOneDecimal(rawDailyCigarettes * reductionFraction),
    remainingCigarettesPerDay: roundOneDecimal(
      (safePm25 * remainingExposureFactor) / BERKELEY_EARTH_PM25_PER_CIGARETTE
    ),
    co2SavedKgPerDay: roundOneDecimal(co2Sum),
  };
}

import { Type, type Schema } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import type { AqiApiResponse } from "@/app/api/aqi/route";
import { AqiServiceError, getCityAirQuality } from "@/lib/aqi";
import { generateContentWithFallback } from "@/lib/gemini";
import { calculateImpactMetrics } from "@/lib/impact";

export interface UserProfile {
  householdType: string;
  commuteMode: string;
  hasPurifier: boolean;
  healthSensitivity: string;
}

export interface DailyRoutineItem {
  id: string;
  timeWindow: string;
  title: string;
  action: string;
  reason: string;
  impactTag: string;
}

export interface IndoorHackItem {
  id: string;
  title: string;
  howTo: string;
  costLevel: "Free" | "Low" | "Moderate";
  impactTag: string;
}

export interface SustainableAlternativeItem {
  id: string;
  currentHabit: string;
  sustainableSwap: string;
  communityBenefit: string;
  impactTag: string;
}

export interface ActionPlanResponse {
  headline: string;
  dailyRoutine: DailyRoutineItem[];
  indoorHacks: IndoorHackItem[];
  sustainableAlternatives: SustainableAlternativeItem[];
  impactExplanation: string;
  meta?: {
    source: "gemini" | "fallback";
    modelUsed: string | null;
  };
}

interface PlanRequestBody {
  city?: unknown;
  aqiData?: unknown;
  profile?: unknown;
}

const PLAN_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    headline: {
      type: Type.STRING,
      description:
        "Short urgent summary tailored to the household profile and live AQI level.",
    },
    dailyRoutine: {
      type: Type.ARRAY,
      minItems: "4",
      maxItems: "4",
      description:
        "Exactly 4 time-blocked daily actions aligned with the city's live hourly AQI and cleanest ventilation window.",
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          timeWindow: { type: Type.STRING },
          title: { type: Type.STRING },
          action: { type: Type.STRING },
          reason: { type: Type.STRING },
          impactTag: { type: Type.STRING },
        },
        required: ["id", "timeWindow", "title", "action", "reason", "impactTag"],
      },
    },
    indoorHacks: {
      type: Type.ARRAY,
      minItems: "4",
      maxItems: "4",
      description:
        "Exactly 4 practical, low-cost Indian indoor air quality hacks tailored to purifier ownership and health sensitivity.",
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          howTo: { type: Type.STRING },
          costLevel: {
            type: Type.STRING,
            format: "enum",
            enum: ["Free", "Low", "Moderate"],
          },
          impactTag: { type: Type.STRING },
        },
        required: ["id", "title", "howTo", "costLevel", "impactTag"],
      },
    },
    sustainableAlternatives: {
      type: Type.ARRAY,
      minItems: "3",
      maxItems: "3",
      description:
        "Exactly 3 sustainable lifestyle or commute swaps tailored to the household commute mode.",
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          currentHabit: { type: Type.STRING },
          sustainableSwap: { type: Type.STRING },
          communityBenefit: { type: Type.STRING },
          impactTag: { type: Type.STRING },
        },
        required: [
          "id",
          "currentHabit",
          "sustainableSwap",
          "communityBenefit",
          "impactTag",
        ],
      },
    },
    impactExplanation: {
      type: Type.STRING,
      description:
        "Empathetic explanation referencing the exact deterministic cigarette-equivalent and CO2 numbers provided, without altering or inventing metrics.",
    },
  },
  required: [
    "headline",
    "dailyRoutine",
    "indoorHacks",
    "sustainableAlternatives",
    "impactExplanation",
  ],
};

function parseProfile(raw: unknown): UserProfile | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }

  const candidate = raw as Record<string, unknown>;
  const householdType =
    typeof candidate.householdType === "string" ? candidate.householdType.trim() : "";
  const commuteMode =
    typeof candidate.commuteMode === "string" ? candidate.commuteMode.trim() : "";
  const healthSensitivity =
    typeof candidate.healthSensitivity === "string"
      ? candidate.healthSensitivity.trim()
      : "";
  const hasPurifier = candidate.hasPurifier;

  if (
    !householdType ||
    !commuteMode ||
    !healthSensitivity ||
    typeof hasPurifier !== "boolean"
  ) {
    return null;
  }

  return {
    householdType,
    commuteMode,
    hasPurifier,
    healthSensitivity,
  };
}

function isValidAqiApiResponse(raw: unknown): raw is AqiApiResponse {
  if (typeof raw !== "object" || raw === null) {
    return false;
  }

  const obj = raw as Record<string, unknown>;
  const location = obj.location as Record<string, unknown> | undefined;
  const current = obj.current as Record<string, unknown> | undefined;
  const vent = obj.bestVentilationWindow as Record<string, unknown> | undefined;
  const impact = obj.impactMetrics as Record<string, unknown> | undefined;

  return Boolean(
    location &&
      typeof location.name === "string" &&
      current &&
      typeof current.pm25 === "number" &&
      typeof current.cpcbCategory === "string" &&
      Array.isArray(obj.hourlyForecast) &&
      vent &&
      typeof vent.startLabel === "string" &&
      typeof vent.endLabel === "string" &&
      impact &&
      typeof impact.cigarettesPerDay === "number" &&
      typeof impact.weeklyCigarettes === "number" &&
      Array.isArray(impact.actionImpacts)
  );
}

function isValidPlanPayload(raw: unknown): raw is Omit<ActionPlanResponse, "meta"> {
  if (typeof raw !== "object" || raw === null) {
    return false;
  }

  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.headline === "string" &&
    obj.headline.trim().length > 0 &&
    Array.isArray(obj.dailyRoutine) &&
    obj.dailyRoutine.length === 4 &&
    Array.isArray(obj.indoorHacks) &&
    obj.indoorHacks.length === 4 &&
    Array.isArray(obj.sustainableAlternatives) &&
    obj.sustainableAlternatives.length === 3 &&
    typeof obj.impactExplanation === "string" &&
    obj.impactExplanation.trim().length > 0
  );
}

function buildDeterministicPlan(
  aqiData: AqiApiResponse,
  profile: UserProfile
): Omit<ActionPlanResponse, "meta"> {
  const { location, current, bestVentilationWindow, impactMetrics } = aqiData;
  const isHighSmog = current.pm25 > 90;

  const hepaAction = impactMetrics.actionImpacts.find(
    (item) => item.id === "hepa-purifier"
  );
  const ventAction = impactMetrics.actionImpacts.find(
    (item) => item.id === "smart-ventilation"
  );
  const mopAction = impactMetrics.actionImpacts.find(
    (item) => item.id === "wet-mop-exhaust"
  );
  const maskAction = impactMetrics.actionImpacts.find(
    (item) => item.id === "n95-mask"
  );
  const commuteAction = impactMetrics.actionImpacts.find(
    (item) => item.id === "clean-commute"
  );
  const inductionAction = impactMetrics.actionImpacts.find(
    (item) => item.id === "avoid-burning-induction"
  );

  return {
    headline: `${location.name} is ${current.cpcbCategory} (${current.pm25} µg/m³ PM2.5): protect your ${profile.householdType.toLowerCase()} (${profile.healthSensitivity}) with sealed indoor air and ${bestVentilationWindow.startLabel}–${bestVentilationWindow.endLabel} ventilation.`,
    dailyRoutine: [
      {
        id: "routine-morning",
        timeWindow: "6:30 AM – 9:30 AM",
        title: "Skip morning outdoor exertion & mask up",
        action: `Keep windows shut during morning inversion smog. Anyone stepping out for ${profile.commuteMode} should wear a snug N95/KN95 mask.`,
        reason: `Cold morning air traps PM2.5 near ground level, posing extra risk for ${profile.healthSensitivity}.`,
        impactTag: `-${maskAction?.exposureReductionPct ?? 30}% outdoor exposure`,
      },
      {
        id: "routine-ventilation",
        timeWindow: `${bestVentilationWindow.startLabel} – ${bestVentilationWindow.endLabel}`,
        title: "Cleanest midday cross-ventilation window",
        action: `Open opposite windows for 10–15 minutes during ${bestVentilationWindow.startLabel}–${bestVentilationWindow.endLabel}, then reseal frames immediately.`,
        reason: `Forecast shows the lowest daytime PM2.5 average (${bestVentilationWindow.averagePm25} µg/m³) in this 2-hour slot.`,
        impactTag: `-${ventAction?.exposureReductionPct ?? 18}% indoor stagnation`,
      },
      {
        id: "routine-evening",
        timeWindow: "5:30 PM – 9:00 PM",
        title: "Contain cooking fumes & evening rush-hour dust",
        action:
          "Run the kitchen exhaust fan or open a single kitchen vent during tadka/frying, keep doors to bedrooms closed, and wet-wipe entry surfaces.",
        reason:
          "Evening traffic emissions coincide with indoor cooking PM2.5 spikes, multiplying lung irritation.",
        impactTag: `-${mopAction?.exposureReductionPct ?? 12}% indoor spikes`,
      },
      {
        id: "routine-night",
        timeWindow: "9:30 PM – 6:30 AM",
        title: profile.hasPurifier
          ? "Overnight HEPA bedroom clean-air zone"
          : "Seal bedroom clean-air zone overnight",
        action: profile.hasPurifier
          ? "Run your bedroom HEPA purifier continuously on sleep/medium mode with doors and window gaps sealed."
          : "Place damp rolled towels along balcony/door gaps in the sleeping room and avoid fans blowing dusty hallway air inside.",
        reason:
          "Eight hours of clean sleeping air gives airways recovery time against winter smog.",
        impactTag: profile.hasPurifier
          ? `-${hepaAction?.exposureReductionPct ?? 35}% daily exposure`
          : "Cleaner 8-hr sleep zone",
      },
    ],
    indoorHacks: [
      {
        id: "hack-wet-mop",
        title: "Wet mop instead of dry jhadu sweeping",
        howTo:
          "Swap morning dry sweeping for a damp microfiber mop or wet pocha with plain water so settled PM2.5 dust isn't kicked back to child/bed height.",
        costLevel: "Free",
        impactTag: `-${mopAction?.exposureReductionPct ?? 12}% indoor dust`,
      },
      {
        id: "hack-no-smoke",
        title: "Pause indoor agarbatti, dhoop & mosquito coils",
        howTo:
          "Switch to electric liquid vaporizers or mesh screens and skip indoor incense/diyas during high-AQI days—burning one stick indoors can spike room PM2.5 sharply.",
        costLevel: "Free",
        impactTag: "Zero indoor combustion",
      },
      {
        id: "hack-draft-seal",
        title: "Seal window & balcony door gaps",
        howTo:
          "Stick foam weatherstripping tape along sliding aluminum window tracks and place a cloth draft-stopper under the main door.",
        costLevel: "Low",
        impactTag: `-${ventAction?.exposureReductionPct ?? 18}% outdoor infiltration`,
      },
      {
        id: "hack-diy-or-hepa",
        title: profile.hasPurifier
          ? "Optimize HEPA placement & pre-filter rinse"
          : "Build a budget box-fan + MERV-13 / HEPA filter",
        howTo: profile.hasPurifier
          ? "Keep the purifier 1–2 feet away from walls and vacuum/rinse the outer mesh pre-filter weekly so winter dust doesn't choke airflow."
          : "Tape a MERV-13 or replacement cylindrical HEPA filter onto the back of a standard table/box fan for an effective clean-air zone in one bedroom.",
        costLevel: profile.hasPurifier ? "Free" : "Moderate",
        impactTag: profile.hasPurifier
          ? `-${hepaAction?.exposureReductionPct ?? 35}% bedroom PM2.5`
          : "Low-cost clean room",
      },
    ],
    sustainableAlternatives: [
      {
        id: "swap-commute",
        currentHabit: `Daily commute via ${profile.commuteMode}`,
        sustainableSwap:
          "Consolidate errands and shift peak-hour solo road trips to Metro, electric bus, or carpool/WFH days.",
        communityBenefit: `Cuts roadside tailpipe PM2.5 near schools and saves ${commuteAction?.co2SavedKgPerDay ?? 2.4} kg CO2/day per commuter.`,
        impactTag: `-${commuteAction?.co2SavedKgPerDay ?? 2.4} kg CO2/day`,
      },
      {
        id: "swap-cooking",
        currentHabit: "Long open-flame simmering and indoor biomass/waste burning",
        sustainableSwap:
          "Use an electric kettle/induction cooktop for tea, boiling water, and short meals, and keep pressure-cooker lids tight.",
        communityBenefit: `Reduces indoor NO2/PM2.5 bursts and saves ${inductionAction?.co2SavedKgPerDay ?? 0.9} kg CO2/day while protecting local air.`,
        impactTag: `-${inductionAction?.co2SavedKgPerDay ?? 0.9} kg CO2/day`,
      },
      {
        id: "swap-waste",
        currentHabit: "Dry leaf sweeping and unsegregated neighborhood waste disposal",
        sustainableSwap:
          "Compost dry garden leaves in society pits and report open garbage/biomass fires via municipal clean-air helplines.",
        communityBenefit: `Prevents toxic winter smoldering smoke across your block and reinforces ${isHighSmog ? "emergency" : "preventive"} neighborhood air quality.`,
        impactTag: "Zero local leaf burning",
      },
    ],
    impactExplanation: `At ${current.pm25} µg/m³ PM2.5 in ${location.name} (${current.cpcbCategory}), breathing ambient air equals ${impactMetrics.cigarettesPerDay} cigarettes/day (${impactMetrics.weeklyCigarettes} cigarettes/week) on the Berkeley Earth scale. Combining habits like wearing an N95 outdoors (-${maskAction?.exposureReductionPct ?? 30}%, saving ${maskAction?.cigarettesSavedPerDay ?? 0} cigarettes/day), timing ventilation (-${ventAction?.exposureReductionPct ?? 18}%, ${ventAction?.co2SavedKgPerDay ?? 0.2} kg CO2/day), wet mopping/exhaust (-${mopAction?.exposureReductionPct ?? 12}%), and shifting commutes (-${commuteAction?.exposureReductionPct ?? 15}%, ${commuteAction?.co2SavedKgPerDay ?? 2.4} kg CO2/day) meaningfully lowers your family's daily inhaled dose and local emissions.`,
  };
}

export async function POST(
  request: NextRequest
): Promise<NextResponse<ActionPlanResponse | { error: string; code: string }>> {
  let body: PlanRequestBody;
  try {
    body = (await request.json()) as PlanRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_REQUEST" },
      { status: 400 }
    );
  }

  const profile = parseProfile(body.profile);
  if (!profile) {
    return NextResponse.json(
      {
        error:
          "Invalid or missing 'profile'. Expected { householdType, commuteMode, hasPurifier, healthSensitivity }.",
        code: "INVALID_PROFILE",
      },
      { status: 400 }
    );
  }

  const requestedCity =
    typeof body.city === "string" && body.city.trim() ? body.city.trim() : "Delhi";

  let aqiData: AqiApiResponse;
  if (isValidAqiApiResponse(body.aqiData)) {
    aqiData = body.aqiData;
  } else {
    try {
      const airQuality = await getCityAirQuality(requestedCity);
      const impactMetrics = calculateImpactMetrics(airQuality.current.pm25);
      aqiData = {
        ...airQuality,
        impactMetrics,
      };
    } catch (error) {
      if (error instanceof AqiServiceError) {
        return NextResponse.json(
          { error: error.message, code: error.code },
          { status: error.statusCode }
        );
      }
      return NextResponse.json(
        { error: "Failed to fetch air quality context.", code: "UPSTREAM_ERROR" },
        { status: 502 }
      );
    }
  }

  const hourlySummary = aqiData.hourlyForecast
    .slice(0, 24)
    .map((pt) => `${pt.hourLabel}: ${pt.pm25}`)
    .join(", ");

  const actionMetricsSummary = aqiData.impactMetrics.actionImpacts
    .map(
      (a) =>
        `- ${a.id} (${a.title}): ${a.exposureReductionPct}% exposure reduction, ${a.cigarettesSavedPerDay} cigarettes/day saved, ${a.co2SavedKgPerDay} kg CO2/day saved`
    )
    .join("\n");

  const systemInstruction = [
    "You are an Urban Air Quality Assistant helping Indian households navigate severe winter smog.",
    "Respond ONLY with JSON matching the provided schema.",
    "STRICT RULE ON NUMBERS: Never invent, recalculate, round differently, or alter any numeric health/CO2 metrics.",
    "In impactExplanation, use ONLY the exact deterministic numbers given in the prompt (PM2.5, cigarettesPerDay, weeklyCigarettes, exposureReductionPct, cigarettesSavedPerDay, co2SavedKgPerDay).",
    "Tailor advice practically and culturally to Indian homes (e.g., pocha/wet mopping, kitchen tadka exhaust, avoiding indoor agarbatti/dhoop/mosquito coils, foam window-track sealing, N95/KN95 fit).",
  ].join(" ");

  const prompt = `Generate a personalized smog protection plan for this Indian household using the live air quality data below.

LOCATION & LIVE AIR QUALITY:
- City: ${aqiData.location.name}${aqiData.location.state ? `, ${aqiData.location.state}` : ""}, ${aqiData.location.country}
- Current PM2.5: ${aqiData.current.pm25} µg/m³ (PM10: ${aqiData.current.pm10} µg/m³, US AQI: ${aqiData.current.usAqi})
- Estimated Indian CPCB Category: ${aqiData.current.cpcbCategory} (Sub-index: ${aqiData.current.cpcbSubIndex})
- Cleanest 2-Hour Daytime Ventilation Window (10 AM - 4 PM local): ${aqiData.bestVentilationWindow.startLabel} to ${aqiData.bestVentilationWindow.endLabel} (Avg PM2.5: ${aqiData.bestVentilationWindow.averagePm25} µg/m³)
- Next 24h Hourly PM2.5 (µg/m³): ${hourlySummary}

HOUSEHOLD PROFILE:
- Household Type: ${profile.householdType}
- Daily Commute Mode: ${profile.commuteMode}
- Owns HEPA Air Purifier: ${profile.hasPurifier ? "Yes" : "No"}
- Health Sensitivity: ${profile.healthSensitivity}

EXACT DETERMINISTIC IMPACT METRICS (DO NOT ALTER THESE NUMBERS):
- Daily Cigarette Equivalent: ${aqiData.impactMetrics.cigarettesPerDay} cigarettes/day
- Weekly Cigarette Equivalent: ${aqiData.impactMetrics.weeklyCigarettes} cigarettes/week
${actionMetricsSummary}

Requirements:
- dailyRoutine: exactly 4 chronological time-blocked items aligned with the hourly PM2.5 curve and the ${aqiData.bestVentilationWindow.startLabel}-${aqiData.bestVentilationWindow.endLabel} ventilation window.
- indoorHacks: exactly 4 realistic Indian household hacks tailored to hasPurifier=${profile.hasPurifier} and "${profile.healthSensitivity}".
- sustainableAlternatives: exactly 3 lifestyle/commute swaps suited to "${profile.commuteMode}".
- impactExplanation: concise, empathetic explanation citing the exact cigarette-equivalent and CO2 numbers above.`;

  try {
    const result = await generateContentWithFallback({
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: PLAN_RESPONSE_SCHEMA,
        temperature: 0.4,
      },
    });

    const parsed = JSON.parse(result.text) as unknown;
    if (isValidPlanPayload(parsed)) {
      return NextResponse.json<ActionPlanResponse>(
        {
          ...parsed,
          meta: {
            source: "gemini",
            modelUsed: result.modelUsed,
          },
        },
        { status: 200 }
      );
    }

    console.warn("[/api/plan] Gemini JSON did not match expected array lengths; using fallback.");
  } catch (error) {
    console.warn(
      "[/api/plan] Gemini generation failed; serving deterministic fallback:",
      error instanceof Error ? error.message : error
    );
  }

  const fallbackPlan = buildDeterministicPlan(aqiData, profile);
  return NextResponse.json<ActionPlanResponse>(
    {
      ...fallbackPlan,
      meta: {
        source: "fallback",
        modelUsed: null,
      },
    },
    { status: 200 }
  );
}

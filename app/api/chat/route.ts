import type { Content } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import type { AqiApiResponse } from "@/app/api/aqi/route";
import { getCityAirQuality } from "@/lib/aqi";
import { generateContentWithFallback } from "@/lib/gemini";
import { calculateImpactMetrics, HOUSEHOLD_ACTION_CATALOG } from "@/lib/impact";

interface ChatHistoryTurn {
  role: "user" | "model";
  text: string;
}

interface ChatProfileContext {
  householdType?: string;
  commuteMode?: string;
  hasPurifier?: boolean;
  healthSensitivity?: string;
}

interface ChatRequestBody {
  message?: unknown;
  history?: unknown;
  context?: {
    city?: unknown;
    aqiData?: unknown;
    profile?: unknown;
  };
}

export interface ChatApiResponse {
  reply: string;
}

function sanitizeHistory(raw: unknown): ChatHistoryTurn[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const sanitized: ChatHistoryTurn[] = [];
  for (const item of raw.slice(-12)) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const turn = item as Record<string, unknown>;
    const role = turn.role;
    const text = typeof turn.text === "string" ? turn.text.trim() : "";
    if ((role === "user" || role === "model") && text) {
      sanitized.push({ role, text });
    }
  }
  return sanitized;
}

function sanitizeProfileContext(raw: unknown): ChatProfileContext | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  return {
    householdType:
      typeof obj.householdType === "string" ? obj.householdType.trim() : undefined,
    commuteMode:
      typeof obj.commuteMode === "string" ? obj.commuteMode.trim() : undefined,
    hasPurifier: typeof obj.hasPurifier === "boolean" ? obj.hasPurifier : undefined,
    healthSensitivity:
      typeof obj.healthSensitivity === "string"
        ? obj.healthSensitivity.trim()
        : undefined,
  };
}

function isUsableAqiData(raw: unknown): raw is AqiApiResponse {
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
      vent &&
      typeof vent.startLabel === "string" &&
      typeof vent.endLabel === "string" &&
      impact &&
      typeof impact.cigarettesPerDay === "number"
  );
}

function buildFallbackReply(
  message: string,
  aqiData: AqiApiResponse | null,
  profile: ChatProfileContext | null
): string {
  const lower = message.toLowerCase();
  const cityLabel = aqiData ? aqiData.location.name : "your city";
  const pm25Text = aqiData
    ? `${aqiData.current.pm25} µg/m³ PM2.5 (${aqiData.current.cpcbCategory}, ~${aqiData.impactMetrics.cigarettesPerDay} cigarettes/day equivalent)`
    : "elevated winter PM2.5 levels";
  const ventText = aqiData
    ? `${aqiData.bestVentilationWindow.startLabel}–${aqiData.bestVentilationWindow.endLabel} (${aqiData.bestVentilationWindow.averagePm25} µg/m³ avg)`
    : "midday between 1:00 PM and 3:00 PM";

  const tips: string[] = [];
  if (
    lower.includes("agarbatti") ||
    lower.includes("incense") ||
    lower.includes("dhoop") ||
    lower.includes("coil") ||
    lower.includes("candle")
  ) {
    tips.push(
      "Avoid burning agarbatti, dhoop, or mosquito coils indoors during winter smog—they release concentrated fine particulates and VOCs directly into sealed rooms. Use electric vaporizers or window mesh instead."
    );
  }
  if (
    lower.includes("mask") ||
    lower.includes("n95") ||
    lower.includes("walk") ||
    lower.includes("outdoor")
  ) {
    tips.push(
      "Skip early-morning outdoor walks when temperature inversion traps smog; wear a snug, nose-pin-sealed N95/KN95 respirator rather than a cloth or loose surgical mask (which fail to seal out PM2.5)."
    );
  }
  if (tips.length === 0) {
    tips.push(
      `Keep windows closed during morning/evening peaks, ventilate briefly only around ${ventText}, wet mop floors instead of dry sweeping, and run kitchen exhaust while cooking.`
    );
  }

  const sensitivityNote = profile?.healthSensitivity
    ? ` For ${profile.healthSensitivity}, keep rescue inhalers/medication handy and create one well-sealed clean sleeping room.`
    : "";

  return `In ${cityLabel}, air quality is currently ${pm25Text}. ${tips.join(" ")}${sensitivityNote}`;
}

export async function POST(
  request: NextRequest
): Promise<NextResponse<ChatApiResponse | { error: string; code: string }>> {
  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_REQUEST" },
      { status: 400 }
    );
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    return NextResponse.json(
      { error: "'message' is required and must be a non-empty string.", code: "INVALID_MESSAGE" },
      { status: 400 }
    );
  }

  const history = sanitizeHistory(body.history);
  const profile = sanitizeProfileContext(body.context?.profile);
  const requestedCity =
    typeof body.context?.city === "string" && body.context.city.trim()
      ? body.context.city.trim()
      : "Delhi";

  let aqiData: AqiApiResponse | null = null;
  if (isUsableAqiData(body.context?.aqiData)) {
    aqiData = body.context.aqiData;
  } else {
    try {
      const live = await getCityAirQuality(requestedCity);
      aqiData = {
        ...live,
        impactMetrics: calculateImpactMetrics(live.current.pm25),
      };
    } catch (error) {
      console.warn(
        "[/api/chat] Live AQI fetch failed; continuing with general guidance:",
        error instanceof Error ? error.message : error
      );
    }
  }

  const actionReference = HOUSEHOLD_ACTION_CATALOG.map(
    (a) => `${a.title}: -${a.exposureReductionPct}% exposure, -${a.co2SavedKgPerDay} kg CO2/day`
  ).join("; ");

  const liveContextBlock = aqiData
    ? [
        `City: ${aqiData.location.name}${aqiData.location.state ? `, ${aqiData.location.state}` : ""}, ${aqiData.location.country}`,
        `Current PM2.5: ${aqiData.current.pm25} µg/m³, PM10: ${aqiData.current.pm10} µg/m³, US AQI: ${aqiData.current.usAqi}`,
        `Estimated Indian CPCB Category: ${aqiData.current.cpcbCategory} (Sub-index ${aqiData.current.cpcbSubIndex})`,
        `Cleanest 2-Hour Daytime Ventilation Window: ${aqiData.bestVentilationWindow.startLabel} to ${aqiData.bestVentilationWindow.endLabel} (avg ${aqiData.bestVentilationWindow.averagePm25} µg/m³)`,
        `Berkeley Earth Cigarette Equivalence: ${aqiData.impactMetrics.cigarettesPerDay} cigarettes/day (${aqiData.impactMetrics.weeklyCigarettes}/week)`,
      ].join("\n")
    : `City requested: ${requestedCity} (live sensor data temporarily unavailable; give general winter-smog guidance without fabricating live readings).`;

  const profileBlock = profile
    ? [
        profile.householdType ? `Household: ${profile.householdType}` : null,
        profile.commuteMode ? `Commute: ${profile.commuteMode}` : null,
        typeof profile.hasPurifier === "boolean"
          ? `Has HEPA Purifier: ${profile.hasPurifier ? "Yes" : "No"}`
          : null,
        profile.healthSensitivity
          ? `Health Sensitivity: ${profile.healthSensitivity}`
          : null,
      ]
        .filter(Boolean)
        .join("\n")
    : "No specific household profile provided.";

  const systemInstruction = `You are the Urban Air Quality Assistant, a concise, practical, and scientifically accurate advisor helping Indian families cope with severe winter smog.

LIVE LOCAL CONTEXT:
${liveContextBlock}

HOUSEHOLD PROFILE:
${profileBlock}

VERIFIED ACTION BENCHMARKS:
${actionReference}

GUIDELINES:
- Keep answers concise (under 180 words, typically 2-4 short paragraphs or crisp bullet points) and immediately actionable.
- Ground advice in the exact live PM2.5, CPCB category, ventilation window, and cigarette-equivalent metric above without inventing or altering numbers.
- Address Indian household realities directly: warn against burning agarbatti, dhoop, mosquito coils, or dry jhadu sweeping indoors during high smog; explain why fitted N95/KN95 masks seal out PM2.5 while cloth/surgical masks leak; recommend wet mopping (pocha), kitchen exhaust while frying/tadka, and brief midday ventilation only during the cleanest slot.
- Do not provide medical diagnoses; advise consulting a doctor if severe respiratory symptoms occur.`;

  const contents: Content[] = [
    ...history.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: "user",
      parts: [{ text: message }],
    },
  ];

  try {
    const result = await generateContentWithFallback({
      contents,
      config: {
        systemInstruction,
        temperature: 0.4,
        maxOutputTokens: 1500,
      },
    });

    const reply = result.text.trim();
    if (reply) {
      return NextResponse.json<ChatApiResponse>({ reply }, { status: 200 });
    }
  } catch (error) {
    console.warn(
      "[/api/chat] Gemini generation failed; serving grounded fallback:",
      error instanceof Error ? error.message : error
    );
  }

  return NextResponse.json<ChatApiResponse>(
    { reply: buildFallbackReply(message, aqiData, profile) },
    { status: 200 }
  );
}

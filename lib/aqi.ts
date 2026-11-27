export type CpcbCategory =
  | "Good"
  | "Satisfactory"
  | "Moderate"
  | "Poor"
  | "Very Poor"
  | "Severe";

export interface LocationInfo {
  queryCity: string;
  name: string;
  state: string | null;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface CurrentAqi {
  time: string;
  pm25: number;
  pm10: number;
  usAqi: number;
  europeanAqi: number;
  cpcbCategory: CpcbCategory;
  cpcbSubIndex: number;
}

export interface HourlyPm25Point {
  time: string;
  hourLabel: string;
  pm25: number;
}

export interface VentilationWindow {
  startTime: string;
  endTime: string;
  startLabel: string;
  endLabel: string;
  averagePm25: number;
  note: string;
}

export interface AqiData {
  location: LocationInfo;
  current: CurrentAqi;
  hourlyForecast: HourlyPm25Point[];
  bestVentilationWindow: VentilationWindow;
}

export type AqiErrorCode = "CITY_NOT_FOUND" | "UPSTREAM_ERROR";

export class AqiServiceError extends Error {
  readonly code: AqiErrorCode;
  readonly statusCode: 404 | 502;

  constructor(code: AqiErrorCode, message: string, statusCode: 404 | 502) {
    super(message);
    this.name = "AqiServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

interface GeocodingResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  admin1?: string;
  timezone?: string;
}

interface GeocodingResponse {
  results?: GeocodingResult[];
}

interface OpenMeteoAirQualityResponse {
  timezone?: string;
  current?: {
    time?: string;
    pm2_5?: number | null;
    pm10?: number | null;
    us_aqi?: number | null;
    european_aqi?: number | null;
  };
  hourly?: {
    time?: string[];
    pm2_5?: Array<number | null>;
  };
}

const GEOCODING_API_URL = "https://geocoding-api.open-meteo.com/v1/search";
const AIR_QUALITY_API_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_CITY = "Delhi";

function roundOneDecimal(value: number): number {
  return Number(value.toFixed(1));
}

function parseIsoHour(isoLocalTime: string): number {
  const hourStr = isoLocalTime.slice(11, 13);
  const parsed = Number.parseInt(hourStr, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatHourLabel(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const period = normalized >= 12 ? "PM" : "AM";
  const twelveHour = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${twelveHour}:00 ${period}`;
}

function addHoursToIsoHour(isoLocalTime: string, hoursToAdd: number): string {
  const datePart = isoLocalTime.slice(0, 10);
  const baseHour = parseIsoHour(isoLocalTime);
  const targetHour = baseHour + hoursToAdd;

  if (targetHour < 24) {
    return `${datePart}T${String(targetHour).padStart(2, "0")}:00`;
  }

  const [year, month, day] = datePart.split("-").map(Number);
  const nextDate = new Date(Date.UTC(year, month - 1, day + Math.floor(targetHour / 24)));
  const y = nextDate.getUTCFullYear();
  const m = String(nextDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(nextDate.getUTCDate()).padStart(2, "0");
  const h = String(targetHour % 24).padStart(2, "0");
  return `${y}-${m}-${d}T${h}:00`;
}

/**
 * Estimates Indian CPCB AQI category and PM2.5 sub-index using official CPCB breakpoints.
 */
export function getCpcbAqiFromPm25(pm25: number): {
  category: CpcbCategory;
  subIndex: number;
} {
  const c = Math.max(0, pm25);

  if (c <= 30) {
    return {
      category: "Good",
      subIndex: Math.round((50 / 30) * c),
    };
  }
  if (c <= 60) {
    return {
      category: "Satisfactory",
      subIndex: Math.round(((100 - 51) / (60 - 30)) * (c - 30) + 51),
    };
  }
  if (c <= 90) {
    return {
      category: "Moderate",
      subIndex: Math.round(((200 - 101) / (90 - 60)) * (c - 60) + 101),
    };
  }
  if (c <= 120) {
    return {
      category: "Poor",
      subIndex: Math.round(((300 - 201) / (120 - 90)) * (c - 90) + 201),
    };
  }
  if (c <= 250) {
    return {
      category: "Very Poor",
      subIndex: Math.round(((400 - 301) / (250 - 120)) * (c - 120) + 301),
    };
  }

  return {
    category: "Severe",
    subIndex: Math.min(
      500,
      Math.round(((500 - 401) / (380 - 250)) * (c - 250) + 401)
    ),
  };
}

/**
 * Resolves a city string via Open-Meteo Geocoding API (defaults to "Delhi").
 */
export async function resolveCityLocation(city?: string | null): Promise<LocationInfo> {
  const queryCity = city?.trim() ? city.trim() : DEFAULT_CITY;
  const url = `${GEOCODING_API_URL}?name=${encodeURIComponent(queryCity)}&count=1&language=en&format=json`;

  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AqiServiceError(
      "UPSTREAM_ERROR",
      `Failed to connect to Open-Meteo Geocoding API: ${error instanceof Error ? error.message : "Unknown network error"}`,
      502
    );
  }

  if (!response.ok) {
    throw new AqiServiceError(
      "UPSTREAM_ERROR",
      `Open-Meteo Geocoding API returned HTTP ${response.status}.`,
      502
    );
  }

  let payload: GeocodingResponse;
  try {
    payload = (await response.json()) as GeocodingResponse;
  } catch {
    throw new AqiServiceError(
      "UPSTREAM_ERROR",
      "Invalid JSON received from Open-Meteo Geocoding API.",
      502
    );
  }

  const match = payload.results?.[0];
  if (!match) {
    throw new AqiServiceError(
      "CITY_NOT_FOUND",
      `Could not find location "${queryCity}". Try a nearby major city or check the spelling.`,
      404
    );
  }

  return {
    queryCity,
    name: match.name,
    state: match.admin1 ?? null,
    country: match.country ?? "Unknown",
    latitude: match.latitude,
    longitude: match.longitude,
    timezone: match.timezone ?? "auto",
  };
}

/**
 * Finds the cleanest consecutive 2-hour daytime ventilation slot between 10:00 AM and 4:00 PM local time.
 */
export function findBestVentilationWindow(
  hourlyForecast: HourlyPm25Point[]
): VentilationWindow {
  let bestSlot: {
    start: HourlyPm25Point;
    endTime: string;
    endHour: number;
    avg: number;
  } | null = null;

  for (let i = 0; i < hourlyForecast.length - 1; i += 1) {
    const first = hourlyForecast[i];
    const second = hourlyForecast[i + 1];
    const firstHour = parseIsoHour(first.time);
    const secondHour = parseIsoHour(second.time);

    // Daytime window strictly within 10:00 AM - 4:00 PM local time (slots starting 10:00 through 14:00)
    const isDaytimeSlot = firstHour >= 10 && firstHour <= 14;
    const isConsecutive =
      second.time === addHoursToIsoHour(first.time, 1) && secondHour === firstHour + 1;

    if (!isDaytimeSlot || !isConsecutive) {
      continue;
    }

    const avg = (first.pm25 + second.pm25) / 2;
    if (!bestSlot || avg < bestSlot.avg) {
      bestSlot = {
        start: first,
        endTime: addHoursToIsoHour(first.time, 2),
        endHour: firstHour + 2,
        avg,
      };
    }
  }

  if (bestSlot) {
    const averagePm25 = roundOneDecimal(bestSlot.avg);
    const startLabel = formatHourLabel(parseIsoHour(bestSlot.start.time));
    const endLabel = formatHourLabel(bestSlot.endHour);

    return {
      startTime: bestSlot.start.time,
      endTime: bestSlot.endTime,
      startLabel,
      endLabel,
      averagePm25,
      note:
        averagePm25 > 120
          ? `Cleanest daytime slot is ${startLabel}–${endLabel}, though outdoor PM2.5 remains high (${averagePm25} µg/m³). Keep ventilation brief (10–15 min) with cross-breeze.`
          : `Lowest daytime PM2.5 occurs between ${startLabel} and ${endLabel} (${averagePm25} µg/m³ avg). Ideal window for brief cross-ventilation.`,
    };
  }

  // Fallback if forecast lacked consecutive daytime pairs
  const daytimePoints = hourlyForecast.filter((pt) => {
    const h = parseIsoHour(pt.time);
    return h >= 10 && h <= 15;
  });
  const pool = daytimePoints.length > 0 ? daytimePoints : hourlyForecast;
  const cleanest = pool.reduce((best, curr) => (curr.pm25 < best.pm25 ? curr : best), pool[0]);
  const startHour = parseIsoHour(cleanest.time);

  return {
    startTime: cleanest.time,
    endTime: addHoursToIsoHour(cleanest.time, 2),
    startLabel: formatHourLabel(startHour),
    endLabel: formatHourLabel(startHour + 2),
    averagePm25: roundOneDecimal(cleanest.pm25),
    note: `Estimated cleanest daytime window based on available hourly forecast (${roundOneDecimal(cleanest.pm25)} µg/m³).`,
  };
}

/**
 * Fetches live AQI, 24-hour hourly PM2.5 forecast, and best daytime ventilation window for a city.
 */
export async function getCityAirQuality(city?: string | null): Promise<AqiData> {
  const location = await resolveCityLocation(city);

  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: "pm2_5,pm10,us_aqi,european_aqi",
    hourly: "pm2_5",
    timezone: "auto",
    forecast_days: "2",
  });

  const url = `${AIR_QUALITY_API_URL}?${params.toString()}`;

  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AqiServiceError(
      "UPSTREAM_ERROR",
      `Failed to connect to Open-Meteo Air Quality API: ${error instanceof Error ? error.message : "Unknown network error"}`,
      502
    );
  }

  if (!response.ok) {
    throw new AqiServiceError(
      "UPSTREAM_ERROR",
      `Open-Meteo Air Quality API returned HTTP ${response.status}.`,
      502
    );
  }

  let payload: OpenMeteoAirQualityResponse;
  try {
    payload = (await response.json()) as OpenMeteoAirQualityResponse;
  } catch {
    throw new AqiServiceError(
      "UPSTREAM_ERROR",
      "Invalid JSON received from Open-Meteo Air Quality API.",
      502
    );
  }

  const currentRaw = payload.current;
  const hourlyTimes = payload.hourly?.time;
  const hourlyPm25 = payload.hourly?.pm2_5;

  if (
    !currentRaw ||
    currentRaw.pm2_5 === null ||
    currentRaw.pm2_5 === undefined ||
    !Array.isArray(hourlyTimes) ||
    !Array.isArray(hourlyPm25) ||
    hourlyTimes.length === 0
  ) {
    throw new AqiServiceError(
      "UPSTREAM_ERROR",
      "Open-Meteo Air Quality API returned incomplete air quality data.",
      502
    );
  }

  const resolvedTimezone = payload.timezone ?? location.timezone;
  const pm25 = roundOneDecimal(currentRaw.pm2_5);
  const pm10 = roundOneDecimal(currentRaw.pm10 ?? 0);
  const usAqi = Math.round(currentRaw.us_aqi ?? 0);
  const europeanAqi = Math.round(currentRaw.european_aqi ?? 0);
  const currentTime = currentRaw.time ?? hourlyTimes[0];
  const currentHourPrefix = `${currentTime.slice(0, 13)}:00`;

  const allHourlyPoints: HourlyPm25Point[] = [];
  for (let i = 0; i < hourlyTimes.length; i += 1) {
    const time = hourlyTimes[i];
    const value = hourlyPm25[i];
    if (typeof time !== "string" || typeof value !== "number" || !Number.isFinite(value)) {
      continue;
    }
    allHourlyPoints.push({
      time,
      hourLabel: formatHourLabel(parseIsoHour(time)),
      pm25: roundOneDecimal(value),
    });
  }

  const upcomingPoints = allHourlyPoints.filter((pt) => pt.time >= currentHourPrefix);
  const hourlyForecast =
    upcomingPoints.length >= 24
      ? upcomingPoints.slice(0, 24)
      : allHourlyPoints.slice(0, 24);

  if (hourlyForecast.length === 0) {
    throw new AqiServiceError(
      "UPSTREAM_ERROR",
      "Open-Meteo Air Quality API returned no valid hourly PM2.5 points.",
      502
    );
  }

  const { category: cpcbCategory, subIndex: cpcbSubIndex } = getCpcbAqiFromPm25(pm25);
  const bestVentilationWindow = findBestVentilationWindow(hourlyForecast);

  return {
    location: {
      ...location,
      timezone: resolvedTimezone,
    },
    current: {
      time: currentTime,
      pm25,
      pm10,
      usAqi,
      europeanAqi,
      cpcbCategory,
      cpcbSubIndex,
    },
    hourlyForecast,
    bestVentilationWindow,
  };
}

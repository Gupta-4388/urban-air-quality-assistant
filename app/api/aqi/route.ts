import { NextRequest, NextResponse } from "next/server";
import {
  AqiServiceError,
  getCityAirQuality,
  type CpcbCategory,
  type CurrentAqi,
  type HourlyPm25Point,
  type LocationInfo,
  type VentilationWindow,
} from "@/lib/aqi";
import {
  calculateImpactMetrics,
  type ActionId,
  type ActionImpact,
  type ImpactMetrics,
  type SelectedImpactSummary,
} from "@/lib/impact";

export interface AqiApiResponse {
  location: LocationInfo;
  current: CurrentAqi;
  hourlyForecast: HourlyPm25Point[];
  bestVentilationWindow: VentilationWindow;
  impactMetrics: ImpactMetrics;
}

export interface AqiApiErrorResponse {
  error: string;
  code: "CITY_NOT_FOUND" | "UPSTREAM_ERROR" | "INTERNAL_ERROR";
}

export type {
  CpcbCategory,
  CurrentAqi,
  HourlyPm25Point,
  LocationInfo,
  VentilationWindow,
  ActionId,
  ActionImpact,
  ImpactMetrics,
  SelectedImpactSummary,
};

export async function GET(
  request: NextRequest
): Promise<NextResponse<AqiApiResponse | AqiApiErrorResponse>> {
  const cityParam = request.nextUrl.searchParams.get("city");
  const city = cityParam?.trim() ? cityParam.trim() : "Delhi";

  try {
    const airQuality = await getCityAirQuality(city);
    const impactMetrics = calculateImpactMetrics(airQuality.current.pm25);

    return NextResponse.json<AqiApiResponse>(
      {
        location: airQuality.location,
        current: airQuality.current,
        hourlyForecast: airQuality.hourlyForecast,
        bestVentilationWindow: airQuality.bestVentilationWindow,
        impactMetrics,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof AqiServiceError) {
      return NextResponse.json<AqiApiErrorResponse>(
        {
          error: error.message,
          code: error.code,
        },
        { status: error.statusCode }
      );
    }

    return NextResponse.json<AqiApiErrorResponse>(
      {
        error: "An unexpected error occurred while fetching air quality data.",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}

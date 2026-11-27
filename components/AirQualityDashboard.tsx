"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import type { AqiApiResponse } from "@/app/api/aqi/route";
import type { ActionPlanResponse, UserProfile } from "@/app/api/plan/route";
import AskAirGuidePanel from "@/components/AskAirGuidePanel";
import HeroExposureSection from "@/components/HeroExposureSection";
import ImpactAndPlanSection, {
  resolveActionIdForCard,
} from "@/components/ImpactAndPlanSection";
import TopControlBar from "@/components/TopControlBar";
import type { ActionId } from "@/lib/impact";

const DEFAULT_CITY = "Delhi";

const DEFAULT_PROFILE: UserProfile = {
  householdType: "Family with Kids",
  commuteMode: "Metro / Public Bus",
  hasPurifier: false,
  healthSensitivity: "Asthma / Respiratory Sensitivity",
};

async function fetchAqiData(cleanCity: string): Promise<AqiApiResponse> {
  const aqiRes = await fetch(`/api/aqi?city=${encodeURIComponent(cleanCity)}`, {
    cache: "no-store",
  });
  const aqiJson = (await aqiRes.json()) as AqiApiResponse | { error?: string };

  if (!aqiRes.ok || !("location" in aqiJson)) {
    throw new Error(
      "error" in aqiJson && aqiJson.error
        ? aqiJson.error
        : `Could not fetch air quality data for "${cleanCity}".`
    );
  }
  return aqiJson;
}

async function fetchTailoredPlan(
  cityName: string,
  aqiData: AqiApiResponse,
  profile: UserProfile
): Promise<ActionPlanResponse> {
  const planRes = await fetch("/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      city: cityName,
      aqiData,
      profile,
    }),
  });
  const planJson = (await planRes.json()) as
    | ActionPlanResponse
    | { error?: string };

  if (!planRes.ok || !("headline" in planJson)) {
    throw new Error(
      "error" in planJson && planJson.error
        ? planJson.error
        : "Could not generate a tailored action plan."
    );
  }
  return planJson;
}

export default function AirQualityDashboard() {
  const [city, setCity] = useState<string>(DEFAULT_CITY);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [aqiData, setAqiData] = useState<AqiApiResponse | null>(null);
  const [planData, setPlanData] = useState<ActionPlanResponse | null>(null);
  const [aqiLoading, setAqiLoading] = useState<boolean>(true);
  const [planLoading, setPlanLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedActionIds, setSelectedActionIds] = useState<ActionId[]>([]);
  const [checkedCardIds, setCheckedCardIds] = useState<string[]>([]);
  const [mobileChatOpen, setMobileChatOpen] = useState<boolean>(false);

  const requestCounterRef = useRef(0);

  async function runCityAndPlanFetch(
    cleanCity: string,
    targetProfile: UserProfile,
    requestId: number,
    isCancelled?: () => boolean
  ) {
    let freshAqi: AqiApiResponse;
    try {
      freshAqi = await fetchAqiData(cleanCity);
      if (isCancelled?.() || requestId !== requestCounterRef.current) {
        return;
      }
      setAqiData(freshAqi);
      setAqiLoading(false);
    } catch (error) {
      if (isCancelled?.() || requestId !== requestCounterRef.current) {
        return;
      }
      setAqiLoading(false);
      setPlanLoading(false);
      setErrorMessage(
        error instanceof Error ? error.message : "Unable to load air quality data."
      );
      return;
    }

    try {
      const freshPlan = await fetchTailoredPlan(
        freshAqi.location.name,
        freshAqi,
        targetProfile
      );
      if (isCancelled?.() || requestId !== requestCounterRef.current) {
        return;
      }
      setPlanData(freshPlan);
      setCheckedCardIds([]);
    } catch (error) {
      if (isCancelled?.() || requestId !== requestCounterRef.current) {
        return;
      }
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to generate action plan."
      );
    } finally {
      if (!isCancelled?.() && requestId === requestCounterRef.current) {
        setPlanLoading(false);
      }
    }
  }

  useEffect(() => {
    let cancelled = false;
    const requestId = ++requestCounterRef.current;

    fetchAqiData(DEFAULT_CITY)
      .then(async (freshAqi) => {
        if (cancelled || requestId !== requestCounterRef.current) {
          return;
        }
        setAqiData(freshAqi);
        setAqiLoading(false);
        try {
          const freshPlan = await fetchTailoredPlan(
            freshAqi.location.name,
            freshAqi,
            DEFAULT_PROFILE
          );
          if (cancelled || requestId !== requestCounterRef.current) {
            return;
          }
          setPlanData(freshPlan);
          setCheckedCardIds([]);
        } catch (planErr) {
          if (!cancelled && requestId === requestCounterRef.current) {
            setErrorMessage(
              planErr instanceof Error
                ? planErr.message
                : "Unable to generate action plan."
            );
          }
        } finally {
          if (!cancelled && requestId === requestCounterRef.current) {
            setPlanLoading(false);
          }
        }
      })
      .catch((aqiErr: unknown) => {
        if (cancelled || requestId !== requestCounterRef.current) {
          return;
        }
        setAqiLoading(false);
        setPlanLoading(false);
        setErrorMessage(
          aqiErr instanceof Error
            ? aqiErr.message
            : "Unable to load air quality data."
        );
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function loadCityAndPlan(targetCity: string, targetProfile: UserProfile) {
    const requestId = ++requestCounterRef.current;
    const cleanCity = targetCity.trim() || DEFAULT_CITY;

    setCity(cleanCity);
    setErrorMessage(null);
    setAqiLoading(true);
    setPlanLoading(true);
    void runCityAndPlanFetch(cleanCity, targetProfile, requestId);
  }

  function handleSelectCity(nextCity: string) {
    void loadCityAndPlan(nextCity, profile);
  }

  function handleRegenerate(cityOverride?: string) {
    void loadCityAndPlan(cityOverride ?? city, profile);
  }

  function handleToggleActionId(actionId: ActionId) {
    setSelectedActionIds((prev) =>
      prev.includes(actionId)
        ? prev.filter((id) => id !== actionId)
        : [...prev, actionId]
    );
  }

  function handleToggleCard(cardId: string, mappedActionId: ActionId | null) {
    const isCurrentlyChecked = checkedCardIds.includes(cardId);
    const nextCheckedIds = isCurrentlyChecked
      ? checkedCardIds.filter((id) => id !== cardId)
      : [...checkedCardIds, cardId];

    setCheckedCardIds(nextCheckedIds);

    if (!mappedActionId) {
      return;
    }

    if (!isCurrentlyChecked) {
      setSelectedActionIds((prev) =>
        prev.includes(mappedActionId) ? prev : [...prev, mappedActionId]
      );
      return;
    }

    // Only uncheck the ActionId if no remaining checked card maps to it
    const allCards = planData
      ? [
          ...planData.dailyRoutine.map((c) => ({
            id: c.id,
            mapped: resolveActionIdForCard(c.impactTag, `${c.title} ${c.action}`),
          })),
          ...planData.indoorHacks.map((c) => ({
            id: c.id,
            mapped: resolveActionIdForCard(c.impactTag, `${c.title} ${c.howTo}`),
          })),
          ...planData.sustainableAlternatives.map((c) => ({
            id: c.id,
            mapped: resolveActionIdForCard(
              c.impactTag,
              `${c.currentHabit} ${c.sustainableSwap}`
            ),
          })),
        ]
      : [];

    const stillCoveredByAnotherCard = allCards.some(
      (c) => nextCheckedIds.includes(c.id) && c.mapped === mappedActionId
    );

    if (!stillCoveredByAnotherCard) {
      setSelectedActionIds((prev) => prev.filter((id) => id !== mappedActionId));
    }
  }

  function handleResetAll() {
    setSelectedActionIds([]);
    setCheckedCardIds([]);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopControlBar
        activeCity={city}
        profile={profile}
        isLoading={aqiLoading || planLoading}
        onSelectCity={handleSelectCity}
        onChangeProfile={setProfile}
        onRegenerate={handleRegenerate}
        onOpenMobileChat={() => setMobileChatOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p className="font-semibold">Unable to load air quality data</p>
                <p className="text-rose-700">{errorMessage}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => void loadCityAndPlan(city, profile)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
              {city.toLowerCase() !== DEFAULT_CITY.toLowerCase() && (
                <button
                  type="button"
                  onClick={() => void loadCityAndPlan(DEFAULT_CITY, profile)}
                  className="rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 transition hover:bg-rose-100"
                >
                  Back to Delhi
                </button>
              )}
            </div>
          </div>
        )}

        <HeroExposureSection aqiData={aqiData} isLoading={aqiLoading} />

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <ImpactAndPlanSection
              pm25={aqiData?.current.pm25 ?? null}
              planData={planData}
              isPlanLoading={planLoading}
              selectedActionIds={selectedActionIds}
              checkedCardIds={checkedCardIds}
              onToggleActionId={handleToggleActionId}
              onToggleCard={handleToggleCard}
              onResetAll={handleResetAll}
            />
          </div>

          <AskAirGuidePanel
            city={city}
            aqiData={aqiData}
            profile={profile}
            mobileOpen={mobileChatOpen}
            onCloseMobile={() => setMobileChatOpen(false)}
          />
        </div>
      </main>
    </div>
  );
}

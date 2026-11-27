"use client";

import { useState, type FormEvent } from "react";
import {
  Car,
  HeartPulse,
  Home,
  MapPin,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Wind,
} from "lucide-react";
import type { UserProfile } from "@/app/api/plan/route";

export const QUICK_CITIES = [
  "Delhi",
  "Hyderabad",
  "Mumbai",
  "Bengaluru",
  "Kolkata",
  "Patna",
] as const;

const HOUSEHOLD_OPTIONS = [
  "Family with Kids",
  "Elderly / Multi-Generational",
  "Working Couple / Solo",
] as const;

const COMMUTE_OPTIONS = [
  "Petrol Car / Two-Wheeler",
  "Metro / Public Bus",
  "Work From Home",
] as const;

const SENSITIVITY_OPTIONS = [
  "Asthma / Respiratory Sensitivity",
  "General Wellness",
] as const;

interface TopControlBarProps {
  activeCity: string;
  profile: UserProfile;
  isLoading: boolean;
  onSelectCity: (city: string) => void;
  onChangeProfile: (nextProfile: UserProfile) => void;
  onRegenerate: (cityOverride?: string) => void;
  onOpenMobileChat: () => void;
}

export default function TopControlBar({
  activeCity,
  profile,
  isLoading,
  onSelectCity,
  onChangeProfile,
  onRegenerate,
  onOpenMobileChat,
}: TopControlBarProps) {
  const [cityInput, setCityInput] = useState(activeCity);
  const [lastSyncedCity, setLastSyncedCity] = useState(activeCity);

  if (activeCity !== lastSyncedCity) {
    setLastSyncedCity(activeCity);
    setCityInput(activeCity);
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = cityInput.trim();
    if (!trimmed) {
      return;
    }
    onSelectCity(trimmed);
  }

  return (
    <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        {/* Brand + City Search */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
                <Wind className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                    AirGuide India
                  </h1>
                  <span className="hidden rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700 ring-1 ring-teal-600/20 sm:inline-block">
                    Winter Smog Shield
                  </span>
                </div>
                <p className="text-xs text-slate-500 sm:text-sm">
                  Live CPCB-calibrated exposure &amp; household action planner
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenMobileChat}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 lg:hidden"
            >
              <MessageSquare className="h-4 w-4" />
              Ask AirGuide
            </button>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto lg:min-w-[420px]"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value)}
                placeholder="Search any Indian city (e.g., Lucknow, Pune)..."
                aria-label="City search"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading || !cityInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <MapPin className="h-4 w-4" />
              Check City
            </button>
          </form>
        </div>

        {/* Quick-select Indian City Chips */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Quick cities:</span>
          {QUICK_CITIES.map((cityName) => {
            const isActive =
              activeCity.toLowerCase() === cityName.toLowerCase();
            return (
              <button
                key={cityName}
                type="button"
                disabled={isLoading}
                onClick={() => {
                  setCityInput(cityName);
                  onSelectCity(cityName);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  isActive
                    ? "bg-teal-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                } disabled:opacity-60`}
              >
                {cityName}
              </button>
            );
          })}
        </div>

        {/* Household Onboarding Bar */}
        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 sm:p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
            <label className="flex flex-col gap-1.5 lg:col-span-3">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Home className="h-3.5 w-3.5 text-teal-600" />
                Household Type
              </span>
              <select
                value={profile.householdType}
                onChange={(e) =>
                  onChangeProfile({ ...profile, householdType: e.target.value })
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
              >
                {HOUSEHOLD_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 lg:col-span-3">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Car className="h-3.5 w-3.5 text-teal-600" />
                Daily Commute
              </span>
              <select
                value={profile.commuteMode}
                onChange={(e) =>
                  onChangeProfile({ ...profile, commuteMode: e.target.value })
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
              >
                {COMMUTE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5 lg:col-span-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <HeartPulse className="h-3.5 w-3.5 text-teal-600" />
                Health Sensitivity
              </span>
              <select
                value={profile.healthSensitivity}
                onChange={(e) =>
                  onChangeProfile({
                    ...profile,
                    healthSensitivity: e.target.value,
                  })
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
              >
                {SENSITIVITY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col gap-1.5 lg:col-span-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
                HEPA Air Purifier
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={profile.hasPurifier}
                onClick={() =>
                  onChangeProfile({
                    ...profile,
                    hasPurifier: !profile.hasPurifier,
                  })
                }
                className="flex h-[38px] items-center justify-between rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 transition hover:border-slate-400"
              >
                <span>{profile.hasPurifier ? "Yes, Own One" : "No Purifier"}</span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    profile.hasPurifier ? "bg-teal-600" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      profile.hasPurifier ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => onRegenerate(cityInput.trim() || activeCity)}
                className="inline-flex h-[38px] w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>Regenerate Tailored Plan</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

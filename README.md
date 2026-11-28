# AirGuide India — Urban Air Quality Assistant

> **Challenge 6: Urban Air Quality Assistant** — Helping Indian families and communities navigate severe winter smog with live hyperlocal AQI data, deterministic health/CO₂ impact math, and personalized household guidance.

> 🚀 **Live Demo:** [https://urban-air-quality-assistant-beige-chi.vercel.app/](https://urban-air-quality-assistant-beige-chi.vercel.app/)

---

## Problem Statement & Overview

Every winter, cities across northern and urban India experience hazardous PM2.5 spikes driven by temperature inversion, vehicular emissions, cooking fumes, and regional biomass burning. Standard AQI apps only report a raw index—leaving families unsure *when* it is safest to ventilate their homes, *how severe* the passive inhalation burden really is, or *which affordable indoor steps* matter most when they do not own an expensive air purifier.

**AirGuide India** bridges that gap by combining:
1. **Real-time Open-Meteo geocoding & 24-hour PM2.5 forecasting** calibrated to Indian CPCB AQI categories.
2. **A deterministic health & sustainability engine** (zero LLM guesswork on numbers) translating PM2.5 into Berkeley Earth cigarette equivalents and habit-level $\text{CO}_2$ savings.
3. **Structured Gemini AI action planning & grounded Q&A** tailored to each household's family structure, commute mode, purifier ownership, and respiratory sensitivities.

---

## Core Features

- **Live City Search & Indian CPCB Calibration:** Search any city (with quick-select chips for `Delhi`, `Hyderabad`, `Mumbai`, `Bengaluru`, `Kolkata`, and `Patna`) to view live **PM2.5**, **PM10**, **US AQI**, and estimated Indian **CPCB AQI category & sub-index** (`Good` through `Severe`).
- **Cleanest Daytime Ventilation Window Finder:** Analyzes the local-time hourly PM2.5 curve between **10:00 AM and 4:00 PM** to pinpoint the safest consecutive 2-hour window to open windows for brief cross-ventilation, paired with a 24-hour PM2.5 sparkline.
- **Cigarette-Equivalent Exposure Meter:** Converts current PM2.5 to daily and weekly cigarette equivalents using the Berkeley Earth benchmark (`PM2.5 / 22`), making invisible particulate risk immediately clear.
- **Sticky Live Household Impact Tracker:** Dynamically recalculates **Smog Exposure Reduced (%)**, **Cigarette-Equivalents Avoided/Day**, and **Daily $\text{CO}_2$ Saved (kg)** in real time via `calculateSelectedImpact` as users toggle habits or check off plan cards.
- **Tailored Household Action Plan (`POST /api/plan`):** Generates:
  - **4 Low-Emission Daily Routine** time blocks aligned to the live hourly forecast.
  - **4 Indian Indoor Air Quality (IAQ) Hacks** (e.g., wet *pocha* mopping over dry *jhadu* sweeping, foam window-track sealing, kitchen *tadka* exhaust, DIY box-fan MERV-13/HEPA filter).
  - **3 Sustainable Alternatives** comparing current habits with community-benefiting commute/cooking swaps.
  - **Deterministic Fallback Resilience:** Automatically serves a complete, profile-aware baseline plan if Gemini is unreachable or quota-exhausted.
- **Grounded Follow-Up Assistant ("Ask AirGuide"):** Context-aware chat panel (`POST /api/chat`) pre-seeded with starter questions and grounded in the active city's live PM2.5, ventilation slot, and household profile.

---

## System Architecture

```text
+-------------------------------------------------------------------+
|                   Next.js App Router Frontend                     |
|                        (app/page.tsx)                             |
|  - TopControlBar (City Search + Household Profile)                |
|  - HeroExposureSection (CPCB Card + Cig Meter + 24h Sparkline)    |
|  - ImpactAndPlanSection (Sticky Tracker + 4/4/3 Checkable Cards)  |
|  - AskAirGuidePanel (Grounded Chat + Starter Questions)           |
+--------------------+----------------------+-----------------------+
                     |                      |
        GET /api/aqi |         POST /api/plan & POST /api/chat
                     v                      v
+-------------------------------------------------------------------+
|                  Next.js Server Route Handlers                    |
|     app/api/aqi/route.ts | app/api/plan/route.ts | chat/route.ts  |
+----------+-----------------------+------------------------+-------+
           |                       |                        |
           v                       v                        v
+------------------+   +-----------------------+   +----------------+
| Open-Meteo APIs  |   | Deterministic Math    |   | @google/genai  |
| - Geocoding      |   | (lib/impact.ts)       |   | (lib/gemini.ts)|
| - Air Quality    |   | - Cigarettes/day      |   | - Primary:     |
|   (24h PM2.5)    |   | - Compounding % drop  |   |   gemini-3.8-  |
| - CPCB & Vent    |   | - Daily CO2 saved kg  |   |   flash        |
|   window (lib/   |   |                       |   | - Fallback:    |
|   aqi.ts)        |   |                       |   |   gemini-3.5-  |
+------------------+   +-----------------------+   |   flash-lite   |
                                                   +----------------+
```

---

## Tech Stack & Project Structure

- **Framework:** Next.js `16.4.6` (App Router, Turbopack, React `19.3`, TypeScript)
- **Styling & Icons:** Tailwind CSS v4, `lucide-react`
- **AI SDK:** `@google/genai` (`gemini-3.8-flash` primary with automatic `429`/`503` fallback to `gemini-3.5-flash-lite`)
- **Air Quality Data:** Free Open-Meteo Geocoding & Air Quality APIs (no external AQI key required)

```text
urban-air-quality-assistant/
├── app/
│   ├── api/
│   │   ├── aqi/route.ts       # GET live AQI, CPCB category, ventilation slot & impact metrics
│   │   ├── plan/route.ts      # POST structured Gemini action plan + deterministic fallback
│   │   └── chat/route.ts      # POST grounded Q&A assistant endpoint
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx               # App Router entry rendering AirQualityDashboard
├── components/
│   ├── AirQualityDashboard.tsx
│   ├── TopControlBar.tsx
│   ├── HeroExposureSection.tsx
│   ├── ImpactAndPlanSection.tsx
│   └── AskAirGuidePanel.tsx
├── lib/
│   ├── aqi.ts                 # Open-Meteo client, CPCB breakpoints & ventilation analyzer
│   ├── impact.ts              # Deterministic Berkeley Earth & CO2 savings engine
│   └── gemini.ts              # Server-only GoogleGenAI client & 429/503 model fallback helper
├── .env.example               # Safe template for GEMINI_API_KEY
└── next.config.ts
```

---

## Local Setup & Deployment

### 1. Local Development

```bash
# Install dependencies
npm install

# Create your local environment file from the template
cp .env.example .env.local
```

Add your Google AI Studio API key to `.env.local` (never commit `.env.local`):

```env
GEMINI_API_KEY=your_actual_gemini_api_key
```

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 2. Deploying to Vercel

1. Push this repository to GitHub (`.env.local` is excluded by `.gitignore`).
2. Import the repository in the [Vercel Dashboard](https://vercel.com/new).
3. Under **Project Settings → Environment Variables**, add `GEMINI_API_KEY`.
4. Deploy—Vercel builds and serves the Next.js App Router frontend and `/api/*` route handlers automatically.

---

## API Endpoints Reference

### `GET /api/aqi?city=Delhi`
Resolves a city (defaults to `"Delhi"`) and returns live air quality, ventilation window, and deterministic action metrics.

- **Success (`200 OK`):**
  ```json
  {
    "location": { "queryCity": "Delhi", "name": "Delhi", "state": "Delhi", "country": "India", "latitude": 28.65, "longitude": 77.23, "timezone": "Asia/Kolkata" },
    "current": { "time": "2026-11-28T00:30", "pm25": 255.2, "pm10": 261.4, "usAqi": 305, "europeanAqi": 148, "cpcbCategory": "Severe", "cpcbSubIndex": 405 },
    "hourlyForecast": [{ "time": "2026-11-28T00:00", "hourLabel": "12:00 AM", "pm25": 255.2 }],
    "bestVentilationWindow": { "startTime": "2026-11-28T14:00", "endTime": "2026-11-28T16:00", "startLabel": "2:00 PM", "endLabel": "4:00 PM", "averagePm25": 89.4, "note": "..." },
    "impactMetrics": { "pm25": 255.2, "cigarettesPerDay": 11.6, "weeklyCigarettes": 81.2, "actionImpacts": [...] }
  }
  ```
- **Errors:** `404` (`CITY_NOT_FOUND`), `502` (`UPSTREAM_ERROR`).

### `POST /api/plan`
Generates a structured JSON action plan tailored to the household profile and live AQI.

- **Request Body:**
  ```json
  {
    "city": "Delhi",
    "aqiData": {},
    "profile": {
      "householdType": "Family with Kids",
      "commuteMode": "Metro / Public Bus",
      "hasPurifier": false,
      "healthSensitivity": "Asthma / Respiratory Sensitivity"
    }
  }
  ```
  *(If `aqiData` is omitted, the server fetches fresh data for `city`.)*
- **Success (`200 OK`):** `{ headline, dailyRoutine[4], indoorHacks[4], sustainableAlternatives[3], impactExplanation, meta }`.

### `POST /api/chat`
Answers follow-up questions grounded in live city metrics and household profile.

- **Request Body:**
  ```json
  {
    "message": "Should I burn agarbatti or mosquito coils tonight?",
    "history": [{ "role": "user", "text": "..." }],
    "context": { "city": "Delhi", "aqiData": {}, "profile": {} }
  }
  ```
- **Success (`200 OK`):** `{ "reply": "..." }`.

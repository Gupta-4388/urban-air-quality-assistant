import {
  ApiError,
  GoogleGenAI,
  type ContentListUnion,
  type GenerateContentConfig,
  type GenerateContentResponse,
} from "@google/genai";

export const PRIMARY_GEMINI_MODEL = "gemini-3.8-flash";
export const FALLBACK_GEMINI_MODEL = "gemini-3.5-flash-lite";

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export interface GenerateWithFallbackParams {
  contents: ContentListUnion;
  config?: GenerateContentConfig;
}

export interface GenerateWithFallbackResult {
  response: GenerateContentResponse;
  text: string;
  modelUsed: string;
  usedFallback: boolean;
}

let cachedClient: { apiKey: string; client: GoogleGenAI } | null = null;

/**
 * Returns a server-side GoogleGenAI client initialized from process.env.GEMINI_API_KEY.
 * Throws GeminiConfigError if called in a browser or if GEMINI_API_KEY is missing.
 */
export function getGeminiClient(): GoogleGenAI {
  if (typeof window !== "undefined") {
    throw new GeminiConfigError(
      "GoogleGenAI must only be initialized on the server."
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiConfigError(
      "Server configuration error: GEMINI_API_KEY environment variable is not set."
    );
  }

  if (cachedClient && cachedClient.apiKey === apiKey) {
    return cachedClient.client;
  }

  const client = new GoogleGenAI({ apiKey });
  cachedClient = { apiKey, client };
  return client;
}

/**
 * Detects HTTP 429 rate-limit / quota or HTTP 503 transient service errors.
 */
export function isTransientOrRateLimitError(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 429 || error.status === 503;
  }

  if (typeof error === "object" && error !== null) {
    const maybeStatus = (error as { status?: unknown; code?: unknown }).status;
    const maybeCode = (error as { code?: unknown }).code;
    if (
      maybeStatus === 429 ||
      maybeStatus === 503 ||
      maybeCode === 429 ||
      maybeCode === 503
    ) {
      return true;
    }
  }

  if (error instanceof Error) {
    const msg = error.message.toUpperCase();
    return (
      msg.includes("429") ||
      msg.includes("503") ||
      msg.includes("RESOURCE_EXHAUSTED") ||
      msg.includes("RATE LIMIT") ||
      msg.includes("UNAVAILABLE") ||
      msg.includes("OVERLOADED")
    );
  }

  return false;
}

/**
 * Calls gemini-3.8-flash as the primary model, automatically falling back to
 * gemini-3.5-flash-lite on HTTP 429 rate-limit or 503 transient errors.
 */
export async function generateContentWithFallback({
  contents,
  config,
}: GenerateWithFallbackParams): Promise<GenerateWithFallbackResult> {
  const ai = getGeminiClient();

  try {
    const response = await ai.models.generateContent({
      model: PRIMARY_GEMINI_MODEL,
      contents,
      config,
    });

    return {
      response,
      text: response.text ?? "",
      modelUsed: PRIMARY_GEMINI_MODEL,
      usedFallback: false,
    };
  } catch (primaryError) {
    if (!isTransientOrRateLimitError(primaryError)) {
      throw primaryError;
    }

    console.warn(
      `[gemini] ${PRIMARY_GEMINI_MODEL} failed with 429/503; falling back to ${FALLBACK_GEMINI_MODEL}.`
    );

    const response = await ai.models.generateContent({
      model: FALLBACK_GEMINI_MODEL,
      contents,
      config,
    });

    return {
      response,
      text: response.text ?? "",
      modelUsed: FALLBACK_GEMINI_MODEL,
      usedFallback: true,
    };
  }
}

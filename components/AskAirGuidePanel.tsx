"use client";

import { useState, type FormEvent } from "react";
import { Bot, MessageSquare, Send, Sparkles, X } from "lucide-react";
import type { AqiApiResponse } from "@/app/api/aqi/route";
import type { ChatApiResponse } from "@/app/api/chat/route";
import type { UserProfile } from "@/app/api/plan/route";

interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
}

interface AskAirGuidePanelProps {
  city: string;
  aqiData: AqiApiResponse | null;
  profile: UserProfile;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function buildStarterQuestions(
  city: string,
  aqiData: AqiApiResponse | null
): string[] {
  const cityLabel = aqiData?.location.name ?? city;
  const ventWindow = aqiData
    ? `${aqiData.bestVentilationWindow.startLabel}–${aqiData.bestVentilationWindow.endLabel}`
    : "midday";

  return [
    `Is it safe for kids to play outside at 5 PM today in ${cityLabel}?`,
    "Should I burn agarbatti or mosquito coils tonight?",
    `Which mask filter rating do we need right now, and how should we use the ${ventWindow} window?`,
  ];
}

export default function AskAirGuidePanel({
  city,
  aqiData,
  profile,
  mobileOpen,
  onCloseMobile,
}: AskAirGuidePanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const starterQuestions = buildStarterQuestions(city, aqiData);

  async function sendQuestion(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) {
      return;
    }

    const baseIndex = messages.length;
    const userMsg: ChatMessage = {
      id: `user-${baseIndex}`,
      role: "user",
      text: trimmed,
    };

    const nextHistory = messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setChatError(null);
    setIsSending(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory,
          context: {
            city,
            aqiData: aqiData ?? undefined,
            profile,
          },
        }),
      });

      const payload = (await response.json()) as
        | ChatApiResponse
        | { error?: string };

      if (!response.ok || !("reply" in payload)) {
        throw new Error(
          "error" in payload && payload.error
            ? payload.error
            : "Could not reach AirGuide right now."
        );
      }

      const modelMsg: ChatMessage = {
        id: `model-${baseIndex + 1}`,
        role: "model",
        text: payload.reply,
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (error) {
      setChatError(
        error instanceof Error
          ? error.message
          : "Unable to get a response. Please try again."
      );
    } finally {
      setIsSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendQuestion(input);
  }

  const panelContent = (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Ask AirGuide</h2>
            <p className="text-[11px] text-slate-500">
              Grounded in {aqiData?.location.name ?? city} live AQI
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close Ask AirGuide drawer"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Messages + Starters */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-3 text-xs leading-relaxed text-teal-900">
              <p className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                Ask anything about today&rsquo;s smog in {aqiData?.location.name ?? city}
              </p>
              <p className="mt-1 text-teal-800/80">
                Replies use your live PM2.5, ventilation slot, and household profile.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Quick Starter Questions
              </p>
              {starterQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={isSending}
                  onClick={() => void sendQuestion(question)}
                  className="flex w-full items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left text-xs font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50/50 disabled:opacity-60"
                >
                  <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                  <span>{question}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap sm:text-sm ${
                    msg.role === "user"
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-800"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {isSending && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  AirGuide is checking local conditions...
                </div>
              </div>
            )}
          </>
        )}

        {chatError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {chatError}
          </div>
        )}
      </div>

      {/* Quick chips bar when conversation already started */}
      {messages.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 px-3 py-2">
          {starterQuestions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isSending}
              onClick={() => void sendQuestion(q)}
              className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-teal-300 hover:text-teal-700"
            >
              {q.length > 36 ? `${q.slice(0, 36)}...` : q}
            </button>
          ))}
        </div>
      )}

      {/* Input Form */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-200 p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about masks, cooking, kids..."
          aria-label="Ask AirGuide a question"
          className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          aria-label="Send message"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block lg:col-span-4">
        <div className="sticky top-3 h-[calc(100vh-2rem)] max-h-[760px]">
          {panelContent}
        </div>
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs lg:hidden">
          <div className="h-full w-full max-w-md p-3">{panelContent}</div>
        </div>
      )}
    </>
  );
}

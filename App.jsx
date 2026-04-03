import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Wind,
  Brain,
  ShieldCheck,
  Briefcase,
  CheckCircle2,
  Sparkles,
  BarChart3,
  Activity,
  TimerReset,
  ArrowLeft,
  HeartPulse,
} from "lucide-react";
import { createClient } from "@supabase/supabase-js";

const APP_NAME = "CyberReset";
const APP_TAGLINE = "Tactical stress recovery for high-pressure technical work";
const DEFAULT_TIMER_SECONDS = 60;
const STORAGE_KEY = "cyberreset-prod-events-v1";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

function safeUUID() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getQueryParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    source: params.get("source") || params.get("utm_source") || "direct",
    campaign: params.get("campaign") || params.get("utm_campaign") || null,
    eventName: params.get("event") || null,
    employer: params.get("company") || params.get("employer") || null,
    kitId: params.get("kit") || null,
  };
}

function average(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function formatDateTime(value) {
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

const modules = [
  {
    id: "calm-my-body",
    title: "Calm My Body",
    shortLabel: "Body",
    description: "Downshift your nervous system quickly.",
    url: "https://pacificmndfl.com/calming-ctrl-alt-calm",
    rationale:
      "Physiological regulation is often the fastest way to reduce acute stress and regain control.",
    instructions:
      "Sit comfortably. Inhale through your nose for 4. Exhale slowly for 6. Repeat for 60 seconds.",
    timerSeconds: 60,
    icon: Wind,
  },
  {
    id: "clear-my-mind",
    title: "Clear My Mind",
    shortLabel: "Mind",
    description: "Ground your attention and reduce mental noise.",
    url: "https://pacificmndfl.com/grounding-ctrl-alt-calm",
    rationale:
      "Grounding techniques help orient attention and reduce cognitive overload.",
    instructions:
      "Look around and name 5 things you see, 4 things you feel, 3 things you hear, 2 things you smell, 1 thing you taste.",
    timerSeconds: 60,
    icon: Brain,
  },
  {
    id: "handle-pressure",
    title: "Handle Pressure",
    shortLabel: "Pressure",
    description: "Stabilize and think clearly under pressure.",
    url: "https://pacificmndfl.com/mindful-checkin-ctrl-alt-calm",
    rationale:
      "Labeling internal state can reduce overwhelm and improve moment-to-moment decision quality.",
    instructions:
      "Notice what you are feeling, where it is in your body, and what you need right now.",
    timerSeconds: 60,
    icon: ShieldCheck,
  },
  {
    id: "work-situation",
    title: "Work Situation",
    shortLabel: "Work",
    description: "Navigate difficult thoughts and situations.",
    url: "https://pacificmndfl.com/imposter-syndrome-ctrl-alt-calm",
    rationale:
      "Structured reframing can interrupt stress-driven thinking patterns.",
    instructions:
      "Write one stressful thought, then list three concrete facts that support your capability or progress.",
    timerSeconds: 75,
    icon: Briefcase,
  },
];

async function getDbAdapter() {
  const canUseSupabase = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

  if (canUseSupabase) {
    try {
      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      return {
        mode: "supabase",
        async insertSessionEvent(row) {
          const { error } = await client.from("session_events").insert([row]);
          if (error) throw error;
        },
        async listSessionEvents() {
          const { data, error } = await client
            .from("session_events")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(500);
          if (error) throw error;
          return data || [];
        },
      };
    } catch (error) {
      console.warn("Supabase unavailable. Falling back to local storage.", error);
    }
  }

  return {
    mode: "local",
    async insertSessionEvent(row) {
      const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      localStorage.setItem(STORAGE_KEY, JSON.stringify([row, ...existing]));
    },
    async listSessionEvents() {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    },
  };
}

function recommendModule(stress, focus) {
  if (stress >= 7 && focus <= 4) return "calm-my-body";
  if (stress >= 6 && focus >= 5) return "clear-my-mind";
  if (stress <= 5 && focus <= 5) return "handle-pressure";
  return "work-situation";
}

export default function App() {
  const [adapter, setAdapter] = useState(null);
  const [adapterMode, setAdapterMode] = useState("loading");
  const [view, setView] = useState("experience");
  const [step, setStep] = useState("home");
  const [sessionId, setSessionId] = useState(() => safeUUID());
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [participantName, setParticipantName] = useState("");
  const [stressPre, setStressPre] = useState(6);
  const [focusPre, setFocusPre] = useState(4);
  const [stressPost, setStressPost] = useState(4);
  const [focusPost, setFocusPost] = useState(6);
  const [notes, setNotes] = useState("");
  const [timerRemaining, setTimerRemaining] = useState(DEFAULT_TIMER_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);
  const [events, setEvents] = useState([]);
  const [saveError, setSaveError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState("");

  const attribution = useMemo(() => getQueryParams(), []);
  const selectedModule = useMemo(
    () => modules.find((m) => m.id === selectedModuleId) || null,
    [selectedModuleId]
  );

  useEffect(() => {
    let mounted = true;
    getDbAdapter().then((db) => {
      if (!mounted) return;
      setAdapter(db);
      setAdapterMode(db.mode);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!adapter) return;
    refreshEvents();
    trackEvent("landing_opened", { metadata: { path: window.location.pathname } }).catch(() => {});
  }, [adapter]);

  useEffect(() => {
    if (!selectedModule) return;
    setTimerRemaining(selectedModule.timerSeconds || DEFAULT_TIMER_SECONDS);
  }, [selectedModule]);

  useEffect(() => {
    if (!timerRunning) return;
    if (timerRemaining <= 0) {
      setTimerRunning(false);
      trackEvent("tool_completed", {
        stress_pre: stressPre,
        focus_pre: focusPre,
        duration_seconds: selectedModule?.timerSeconds || DEFAULT_TIMER_SECONDS,
      }).then(refreshEvents).catch(() => setSaveError("Could not save tool completion."));
      setToast("Tool complete");
      return;
    }
    const interval = setInterval(() => setTimerRemaining((prev) => prev - 1), 1000);
    return () => clearInterval(interval);
  }, [timerRunning, timerRemaining]);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(timeout);
  }, [toast]);

  async function refreshEvents() {
    if (!adapter) return;
    try {
      const rows = await adapter.listSessionEvents();
      setEvents(rows || []);
    } catch (error) {
      console.error(error);
      setSaveError("Could not load analytics data.");
    }
  }

  async function trackEvent(eventType, payload = {}) {
    if (!adapter) return;
    const row = {
      id: safeUUID(),
      session_id: sessionId,
      participant_name: participantName || null,
      module_id: selectedModuleId,
      event_type: eventType,
      stress_pre: typeof payload.stress_pre === "number" ? payload.stress_pre : null,
      focus_pre: typeof payload.focus_pre === "number" ? payload.focus_pre : null,
      stress_post: typeof payload.stress_post === "number" ? payload.stress_post : null,
      focus_post: typeof payload.focus_post === "number" ? payload.focus_post : null,
      notes: payload.notes || null,
      duration_seconds: typeof payload.duration_seconds === "number" ? payload.duration_seconds : null,
      source: attribution.source,
      campaign: attribution.campaign,
      event_name: attribution.eventName,
      employer: attribution.employer,
      kit_id: attribution.kitId,
      metadata: payload.metadata || null,
      created_at: new Date().toISOString(),
    };
    await adapter.insertSessionEvent(row);
  }

  async function handleSelectModule(moduleId) {
    setSelectedModuleId(moduleId);
    setStep("precheck");
    setSaveError("");
    try {
      await trackEvent("module_selected", { metadata: { selected_module_id: moduleId } });
      await refreshEvents();
    } catch {
      setSaveError("Could not save module selection.");
    }
  }

  async function handleBeginTool() {
    setStep("deploy");
    setTimerRunning(false);
    try {
      await trackEvent("precheck_completed", { stress_pre: stressPre, focus_pre: focusPre });
      await refreshEvents();
    } catch {
      setSaveError("Could not save pre-check data.");
    }
  }

  async function handleStartTimer() {
    setTimerRunning(true);
    setToast("Timer started");
    try {
      await trackEvent("tool_started", {
        stress_pre: stressPre,
        focus_pre: focusPre,
        duration_seconds: selectedModule?.timerSeconds || DEFAULT_TIMER_SECONDS,
      });
      await refreshEvents();
    } catch {
      setSaveError("Could not save tool start event.");
    }
  }

  async function handlePostSubmit() {
    setSaveError("");
    setIsSaving(true);
    try {
      await trackEvent("module_completed", {
        stress_pre: stressPre,
        focus_pre: focusPre,
        stress_post: stressPost,
        focus_post: focusPost,
        notes,
        duration_seconds: selectedModule?.timerSeconds || DEFAULT_TIMER_SECONDS,
        metadata: {
          stress_delta: stressPre - stressPost,
          focus_delta: focusPost - focusPre,
        },
      });
      await refreshEvents();
      setStep("done");
      setToast("Session saved");
    } catch {
      setSaveError("Could not save session.");
    } finally {
      setIsSaving(false);
    }
  }

  function handleStartAnotherReset() {
    setSessionId(safeUUID());
    setSelectedModuleId(null);
    setParticipantName("");
    setStressPre(6);
    setFocusPre(4);
    setStressPost(4);
    setFocusPost(6);
    setNotes("");
    setTimerRunning(false);
    setTimerRemaining(DEFAULT_TIMER_SECONDS);
    setStep("home");
    setView("experience");
    setSaveError("");
  }

  const completedSessions = useMemo(
    () => events.filter((e) => e.event_type === "module_completed"),
    [events]
  );
  const toolStarts = useMemo(() => events.filter((e) => e.event_type === "tool_started"), [events]);
  const landingOpens = useMemo(() => events.filter((e) => e.event_type === "landing_opened"), [events]);

  const avgStressDrop = useMemo(() => {
    const deltas = completedSessions
      .map((e) => Number(e.stress_pre) - Number(e.stress_post))
      .filter((n) => !Number.isNaN(n));
    return average(deltas);
  }, [completedSessions]);

  const avgFocusGain = useMemo(() => {
    const deltas = completedSessions
      .map((e) => Number(e.focus_post) - Number(e.focus_pre))
      .filter((n) => !Number.isNaN(n));
    return average(deltas);
  }, [completedSessions]);

  const completionRate = useMemo(() => {
    if (!toolStarts.length) return 0;
    return (completedSessions.length / toolStarts.length) * 100;
  }, [completedSessions.length, toolStarts.length]);

  const uniqueSessions = useMemo(() => new Set(events.map((e) => e.session_id)).size, [events]);

  const moduleCounts = useMemo(() => {
    const counts = Object.fromEntries(modules.map((m) => [m.id, 0]));
    for (const row of completedSessions) {
      if (row.module_id) counts[row.module_id] = (counts[row.module_id] || 0) + 1;
    }
    return counts;
  }, [completedSessions]);

  const topModule = useMemo(() => {
    const entries = Object.entries(moduleCounts).sort((a, b) => b[1] - a[1]);
    if (!entries.length || entries[0][1] === 0) return "—";
    return modules.find((m) => m.id === entries[0][0])?.title || entries[0][0];
  }, [moduleCounts]);

  const multiToolSessions = useMemo(() => {
    const map = {};
    events.forEach((e) => {
      if (!e.session_id) return;
      if (!map[e.session_id]) map[e.session_id] = new Set();
      if (e.module_id) map[e.session_id].add(e.module_id);
    });
    return Object.values(map).filter((s) => s.size > 1).length;
  }, [events]);

  const avgTimeToComplete = useMemo(() => {
    const durations = completedSessions.map((e) => e.duration_seconds).filter(Boolean);
    return average(durations);
  }, [completedSessions]);

  const percentStressReduction = useMemo(() => {
    if (!completedSessions.length) return 0;
    const reductions = completedSessions.map((e) =>
      (Number(e.stress_pre) - Number(e.stress_post)) / Math.max(Number(e.stress_pre), 1)
    );
    return average(reductions) * 100;
  }, [completedSessions]);

  const recommendationId = recommendModule(stressPre, focusPre);

  function exportCSV() {
    if (!events.length) return;
    const headers = Object.keys(events[0]);
    const escapeCell = (v) => {
      if (v == null) return "";
      const s = typeof v === "object" ? JSON.stringify(v) : String(v);
      return `"${s.replaceAll('"', '""')}"`;
    };
    const csv = [
      headers.join(","),
      ...events.map((row) => headers.map((h) => escapeCell(row[h])).join(",")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "cyberreset-data.csv";
    link.click();
  }

  const cardGradients = {
    "calm-my-body": "from-cyan-400/20 to-blue-500/20",
    "clear-my-mind": "from-violet-400/20 to-fuchsia-500/20",
    "handle-pressure": "from-amber-300/20 to-orange-500/20",
    "work-situation": "from-emerald-300/20 to-green-500/20",
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
        <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm text-white/80 backdrop-blur">
              <Sparkles className="h-4 w-4" />
              Built by a psychologist
            </div>
            <h1 className="text-4xl font-semibold tracking-tight md:text-6xl">{APP_NAME}</h1>
            <p className="mt-3 max-w-3xl text-base leading-7 text-white/70 md:text-lg">
              {APP_TAGLINE}. Capture measurable pre/post shifts, segment by event, sponsor, or kit, and create a calmer experience for technical teams.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              className={`rounded-2xl px-4 py-2 ${view === "experience" ? "bg-white text-slate-950" : "bg-white/10 text-white"}`}
              onClick={() => setView("experience")}
            >
              Experience
            </button>
            <button
              className={`rounded-2xl px-4 py-2 ${view === "dashboard" ? "bg-white text-slate-950" : "bg-white/10 text-white"}`}
              onClick={() => setView("dashboard")}
            >
              Dashboard
            </button>
          </div>
        </header>

        <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
          <Badge>Data mode: {adapterMode}</Badge>
          <Badge>Source: {attribution.source || "direct"}</Badge>
          {attribution.eventName && <Badge>Event: {attribution.eventName}</Badge>}
          {attribution.employer && <Badge>Company: {attribution.employer}</Badge>}
          {attribution.kitId && <Badge>Kit: {attribution.kitId}</Badge>}
        </div>

        {saveError && (
          <div className="mb-6 rounded-2xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-red-100">
            {saveError}
          </div>
        )}

        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="fixed right-4 top-4 z-50 rounded-2xl border border-white/10 bg-slate-900/95 px-4 py-3 text-sm shadow-2xl backdrop-blur"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>

        {view === "experience" ? (
          <>
            {step === "home" && (
              <section>
                <div className="mb-8 max-w-2xl">
                  <h2 className="text-2xl font-medium md:text-3xl">What do you need right now?</h2>
                  <p className="mt-3 text-white/65">
                    Choose one short tool. The experience is designed to feel low-friction, calm, and clinically grounded.
                  </p>
                  <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/75">
                    Based on your default check-in pattern, the current recommended path is{" "}
                    <span className="font-semibold text-white">
                      {modules.find((m) => m.id === recommendationId)?.title}
                    </span>.
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {modules.map((module) => {
                    const Icon = module.icon;
                    const recommended = recommendationId === module.id;
                    return (
                      <motion.button
                        key={module.id}
                        whileHover={{ y: -4, scale: 1.01 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => handleSelectModule(module.id)}
                        className={`rounded-[2rem] border ${recommended ? "border-white/40 ring-2 ring-white/20" : "border-white/10"} bg-gradient-to-br ${cardGradients[module.id]} p-5 text-left shadow-2xl transition-all duration-300 hover:border-white/20`}
                      >
                        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 backdrop-blur">
                          <Icon className="h-6 w-6" />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-xl font-semibold tracking-tight">{module.title}</div>
                          {recommended && <Badge>Recommended</Badge>}
                        </div>
                        <div className="mt-2 text-sm leading-6 text-white/75">{module.description}</div>
                        <div className="mt-5 text-sm font-medium text-white/90">Start reset →</div>
                      </motion.button>
                    );
                  })}
                </div>
              </section>
            )}

            {step !== "home" && selectedModule && (
              <div className="grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
                {step === "precheck" && (
                  <>
                    <Panel title="Pre-check" icon={selectedModule.icon}>
                      <Field label="Name (optional)">
                        <input
                          value={participantName}
                          onChange={(e) => setParticipantName(e.target.value)}
                          placeholder="Optional"
                          className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none"
                        />
                      </Field>
                      <SliderField label="How stressed are you right now?" value={stressPre} onChange={setStressPre} />
                      <SliderField label="How focused do you feel right now?" value={focusPre} onChange={setFocusPre} />
                      <div className="flex flex-wrap gap-3 pt-2">
                        <button className="rounded-2xl bg-white px-4 py-2 text-slate-950" onClick={handleBeginTool}>
                          Deploy tool
                        </button>
                        <button className="rounded-2xl bg-white/10 px-4 py-2 text-white" onClick={() => setStep("home")}>
                          <ArrowLeft className="mr-2 inline h-4 w-4" />
                          Back
                        </button>
                      </div>
                    </Panel>
                    <Panel title={selectedModule.title}>
                      <p className="leading-7 text-white/75">{selectedModule.description}</p>
                      <div className="mt-4 rounded-2xl border border-white/10 bg-black/20 p-4 text-sm leading-7 text-white/75">
                        {selectedModule.rationale}
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Badge>{selectedModule.timerSeconds} second intervention</Badge>
                        <Badge>Squarespace URL saved</Badge>
                      </div>
                    </Panel>
                  </>
                )}

                {step === "deploy" && (
                  <>
                    <Panel title={selectedModule.title} icon={selectedModule.icon}>
                      <div className="rounded-[2rem] border border-white/10 bg-black/20 p-6">
                        <p className="text-lg leading-8 text-white/90">{selectedModule.instructions}</p>
                        <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-5">
                          <div className="mb-3 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-sm text-white/70">
                              <TimerReset className="h-4 w-4" />
                              Guided timer
                            </div>
                            <div className="text-sm text-white/80">{timerRemaining}s remaining</div>
                          </div>
                          <Progress value={Math.max(0, ((selectedModule.timerSeconds - timerRemaining) / selectedModule.timerSeconds) * 100)} />
                          <div className="mt-4 flex flex-wrap gap-3">
                            {!timerRunning ? (
                              <button className="rounded-2xl bg-white px-4 py-2 text-slate-950" onClick={handleStartTimer}>
                                Start timer
                              </button>
                            ) : (
                              <button className="rounded-2xl bg-white px-4 py-2 text-slate-950" onClick={() => setTimerRunning(false)}>
                                Pause
                              </button>
                            )}
                            <button className="rounded-2xl bg-white/10 px-4 py-2 text-white" onClick={() => setStep("postcheck")}>
                              Re-assess
                            </button>
                            <a className="rounded-2xl bg-white/10 px-4 py-2 text-white" href={selectedModule.url} target="_blank" rel="noreferrer">
                              Open Squarespace module
                            </a>
                          </div>
                        </div>
                      </div>
                    </Panel>
                    <Panel title="Why this helps">
                      <p className="text-sm leading-7 text-white/75">{selectedModule.rationale}</p>
                      <p className="mt-4 text-sm leading-7 text-white/75">
                        The goal is not to eliminate pressure. It is to shorten time spent stuck in unhelpful activation and restore enough regulation to proceed.
                      </p>
                      <div className="mt-4">
                        <Badge>Neurodivergent-friendly</Badge>
                      </div>
                    </Panel>
                  </>
                )}

                {step === "postcheck" && (
                  <div className="lg:col-span-2">
                    <Panel title="Re-assess">
                      <SliderField label="How stressed are you now?" value={stressPost} onChange={setStressPost} />
                      <SliderField label="How focused do you feel now?" value={focusPost} onChange={setFocusPost} />
                      <Field label="What helped most? (optional)">
                        <textarea
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Any quick observation or context"
                          className="min-h-[120px] w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none"
                        />
                      </Field>
                      <div className="flex flex-wrap gap-3 pt-2">
                        <button className="rounded-2xl bg-white px-4 py-2 text-slate-950" onClick={handlePostSubmit} disabled={isSaving}>
                          {isSaving ? "Saving..." : "Complete session"}
                        </button>
                        <button className="rounded-2xl bg-white/10 px-4 py-2 text-white" onClick={() => setStep("deploy")}>
                          <ArrowLeft className="mr-2 inline h-4 w-4" />
                          Back
                        </button>
                      </div>
                    </Panel>
                  </div>
                )}

                {step === "done" && (
                  <div className="lg:col-span-2">
                    <Panel>
                      <div className="flex flex-col items-center px-6 py-8 text-center">
                        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400/15">
                          <CheckCircle2 className="h-8 w-8 text-emerald-300" />
                        </div>
                        <h2 className="text-3xl font-semibold">Nice work.</h2>
                        <p className="mt-3 max-w-lg leading-7 text-white/70">
                          Your session was captured and is ready for dashboard analysis, reporting, and product iteration.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                          <button className="rounded-2xl bg-white px-4 py-2 text-slate-950" onClick={handleStartAnotherReset}>
                            Start another reset
                          </button>
                        </div>
                      </div>
                    </Panel>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <section className="space-y-6">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">Founder dashboard</h2>
              <p className="mt-2 text-white/65">
                A simple traction and outcomes layer for sponsor conversations, investor updates, and product learning.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Landing opens" value={landingOpens.length} icon={Activity} />
              <MetricCard label="Unique sessions" value={uniqueSessions} icon={BarChart3} />
              <MetricCard label="Tool starts" value={toolStarts.length} icon={TimerReset} />
              <MetricCard label="Completed sessions" value={completedSessions.length} icon={CheckCircle2} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <MetricCard label="Average stress drop" value={avgStressDrop.toFixed(1)} icon={HeartPulse} />
              <MetricCard label="Average focus gain" value={avgFocusGain.toFixed(1)} icon={Brain} />
              <MetricCard label="Completion rate" value={`${completionRate.toFixed(0)}%`} icon={Sparkles} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <MetricCard label="Multi-tool sessions" value={multiToolSessions} icon={BarChart3} />
              <MetricCard label="Avg completion time (s)" value={avgTimeToComplete.toFixed(0)} icon={TimerReset} />
              <MetricCard label="Avg % stress reduction" value={`${percentStressReduction.toFixed(0)}%`} icon={HeartPulse} />
            </div>
            <div className="grid gap-6 lg:grid-cols-[1fr_.9fr]">
              <Panel title="Module usage">
                {modules.map((module) => {
                  const count = moduleCounts[module.id] || 0;
                  const pct = (count / Math.max(...Object.values(moduleCounts), 1)) * 100;
                  return (
                    <div key={module.id} className="mb-4">
                      <div className="mb-2 flex items-center justify-between text-sm">
                        <span>{module.title}</span>
                        <span className="text-white/65">{count}</span>
                      </div>
                      <Progress value={pct} />
                    </div>
                  );
                })}
              </Panel>
              <Panel title="Key signals">
                <div className="space-y-3 text-sm leading-7 text-white/75">
                  <p>Top module right now: {topModule}</p>
                  <p>Pre/post capture is in place for stress and focus.</p>
                  <p>Attribution is available through query params for sponsors, events, and kit IDs.</p>
                  <p>Ready to export into investor visuals or sponsor outcome summaries.</p>
                  <button className="mt-2 rounded-2xl bg-white px-4 py-2 text-slate-950" onClick={exportCSV}>
                    Export CSV
                  </button>
                </div>
              </Panel>
            </div>
            <Panel title="Recent completions">
              <div className="space-y-3">
                {completedSessions.length === 0 && <div className="text-white/60">No completed sessions yet.</div>}
                {completedSessions.slice(0, 8).map((event) => (
                  <div
                    key={event.id}
                    className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-black/20 p-4 md:flex-row md:items-center md:justify-between"
                  >
                    <div>
                      <div className="font-medium">{modules.find((m) => m.id === event.module_id)?.title || event.module_id}</div>
                      <div className="text-sm text-white/55">{formatDateTime(event.created_at)}</div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-sm text-white/75">
                      <Badge>Stress {event.stress_pre} → {event.stress_post}</Badge>
                      <Badge>Focus {event.focus_pre} → {event.focus_post}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          </section>
        )}
      </div>
    </div>
  );
}

function Panel({ title, icon: Icon, children }) {
  return (
    <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 text-white shadow-2xl backdrop-blur">
      {title && (
        <div className="mb-5 flex items-center gap-3 text-2xl font-semibold">
          {Icon ? <Icon className="h-6 w-6" /> : null}
          {title}
        </div>
      )}
      {children}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="mb-6 space-y-2">
      <label className="block text-sm text-white/85">{label}</label>
      {children}
    </div>
  );
}

function SliderField({ label, value, onChange }) {
  return (
    <div className="mb-6 space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-sm text-white/85">{label}</label>
        <span className="text-sm text-white/65">{value}/10</span>
      </div>
      <input
        type="range"
        min="0"
        max="10"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/10"
      />
      <div className="flex justify-between text-xs text-white/40">
        <span>Low</span>
        <span>High</span>
      </div>
    </div>
  );
}

function MetricCard({ label, value, icon: Icon }) {
  return (
    <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 text-white backdrop-blur">
      <div className="flex items-center justify-between">
        <div className="text-sm text-white/60">{label}</div>
        {Icon ? <Icon className="h-4 w-4 text-white/50" /> : null}
      </div>
      <div className="mt-2 text-4xl font-semibold tracking-tight">{value}</div>
    </div>
  );
}

function Badge({ children }) {
  return (
    <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-1 text-sm text-white">
      {children}
    </span>
  );
}

function Progress({ value }) {
  return (
    <div className="h-3 overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full bg-white/80" style={{ width: `${value}%` }} />
    </div>
  );
}

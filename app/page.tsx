"use client";

import { useMemo, useState, useEffect, useCallback, useRef } from "react";
import { getTaskUrl, getBetaTaskUrl, PROBE_RANGES } from "@/lib/problems";

type Mode = "single" | "set";
type LoadStatus = "idle" | "loading" | "ready" | "error";

interface TitleCache {
  [id: string]: string | null;
}

interface TaskListCache {
  ids: string[];
  fetchedAt: number;
}

const CACHE_KEY_LIST = "pith.tasklist.v2";
const CACHE_KEY_TITLES = "pith.titles.v2";
const CACHE_KEY_HISTORY = "pith.history.v2";
const LIST_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 วัน

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function chunk<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export default function Home() {
  // Task list discovery
  const [taskIds, setTaskIds] = useState<string[]>([]);
  const [loadStatus, setLoadStatus] = useState<LoadStatus>("idle");
  const [loadProgress, setLoadProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: PROBE_RANGES.length,
  });

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [excludeRecent, setExcludeRecent] = useState(true);
  const [rangeMin, setRangeMin] = useState<string>("");
  const [rangeMax, setRangeMax] = useState<string>("");

  // Mode
  const [mode, setMode] = useState<Mode>("single");
  const [setSize, setSetSize] = useState<number>(5);

  // Results
  const [results, setResults] = useState<string[]>([]);
  const [rolling, setRolling] = useState(false);
  const [tickerId, setTickerId] = useState<string>("0000");
  const [history, setHistory] = useState<string[]>([]);

  // Title cache
  const [titles, setTitles] = useState<TitleCache>({});
  const [loadingTitles, setLoadingTitles] = useState<Set<string>>(new Set());
  const inFlightRef = useRef<Set<string>>(new Set());

  // Load saved data on mount
  useEffect(() => {
    try {
      const savedHistory = localStorage.getItem(CACHE_KEY_HISTORY);
      if (savedHistory) setHistory(JSON.parse(savedHistory));
      const savedTitles = localStorage.getItem(CACHE_KEY_TITLES);
      if (savedTitles) setTitles(JSON.parse(savedTitles));
    } catch {
      /* ignore */
    }
  }, []);

  // Persist
  useEffect(() => {
    try {
      localStorage.setItem(CACHE_KEY_HISTORY, JSON.stringify(history));
    } catch {}
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(CACHE_KEY_TITLES, JSON.stringify(titles));
    } catch {}
  }, [titles]);

  // Load task list (from cache or fresh probe)
  const loadTaskList = useCallback(async (force = false) => {
    setLoadStatus("loading");
    setLoadProgress({ done: 0, total: PROBE_RANGES.length });

    // ลอง cache ก่อน
    if (!force) {
      try {
        const cached = localStorage.getItem(CACHE_KEY_LIST);
        if (cached) {
          const parsed: TaskListCache = JSON.parse(cached);
          if (Date.now() - parsed.fetchedAt < LIST_TTL_MS && parsed.ids.length > 0) {
            setTaskIds(parsed.ids);
            setLoadStatus("ready");
            setLoadProgress({ done: PROBE_RANGES.length, total: PROBE_RANGES.length });
            return;
          }
        }
      } catch {}
    }

    // Probe จาก API ทีละช่วง
    const allIds: string[] = [];
    for (let i = 0; i < PROBE_RANGES.length; i++) {
      const [from, to] = PROBE_RANGES[i];
      try {
        const res = await fetch(`/api/task-list?from=${from}&to=${to}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.ids)) {
            allIds.push(...data.ids);
          }
        }
      } catch {
        /* skip range on error */
      }
      setLoadProgress({ done: i + 1, total: PROBE_RANGES.length });
      // อัปเดต UI ทันทีเมื่อแต่ละช่วงเสร็จ
      setTaskIds([...allIds].sort());
    }

    if (allIds.length === 0) {
      setLoadStatus("error");
      return;
    }

    const sorted = [...new Set(allIds)].sort();
    setTaskIds(sorted);
    setLoadStatus("ready");

    try {
      localStorage.setItem(
        CACHE_KEY_LIST,
        JSON.stringify({ ids: sorted, fetchedAt: Date.now() })
      );
    } catch {}
  }, []);

  // Auto-load on mount
  useEffect(() => {
    loadTaskList(false);
  }, [loadTaskList]);

  // Fetch titles for given IDs (batched, deduped)
  const fetchTitles = useCallback(
    async (ids: string[]) => {
      const need = ids.filter(
        (id) => !(id in titles) && !inFlightRef.current.has(id)
      );
      if (need.length === 0) return;

      need.forEach((id) => inFlightRef.current.add(id));
      setLoadingTitles((prev) => {
        const next = new Set(prev);
        need.forEach((id) => next.add(id));
        return next;
      });

      const batches = chunk(need, 25);
      for (const batch of batches) {
        try {
          const res = await fetch(`/api/task-meta?ids=${batch.join(",")}`);
          if (!res.ok) throw new Error("fetch failed");
          const data = await res.json();
          const tasksMap = data.tasks as Record<string, { title: string | null }>;

          setTitles((prev) => {
            const next = { ...prev };
            for (const id of batch) {
              next[id] = tasksMap[id]?.title ?? null;
            }
            return next;
          });
        } catch {
          setTitles((prev) => {
            const next = { ...prev };
            for (const id of batch) {
              if (!(id in next)) next[id] = null;
            }
            return next;
          });
        } finally {
          batch.forEach((id) => inFlightRef.current.delete(id));
          setLoadingTitles((prev) => {
            const next = new Set(prev);
            batch.forEach((id) => next.delete(id));
            return next;
          });
        }
      }
    },
    [titles]
  );

  useEffect(() => {
    if (results.length > 0) fetchTitles(results);
  }, [results, fetchTitles]);

  // Candidates
  const candidates = useMemo(() => {
    const recent = excludeRecent ? new Set(history.slice(0, 20)) : new Set<string>();
    const min = rangeMin ? Number(rangeMin) : -Infinity;
    const max = rangeMax ? Number(rangeMax) : Infinity;

    return taskIds.filter((id) => {
      if (recent.has(id)) return false;
      const num = Number(id);
      if (num < min || num > max) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleMatch = (titles[id] ?? "").toLowerCase().includes(q);
        const idMatch = id.includes(q);
        if (!titleMatch && !idMatch) return false;
      }
      return true;
    });
  }, [taskIds, searchQuery, excludeRecent, history, titles, rangeMin, rangeMax]);

  // Roll animation
  useEffect(() => {
    if (!rolling) return;
    const timer = setInterval(() => {
      const pool = candidates.length > 0 ? candidates : taskIds;
      if (pool.length > 0) {
        setTickerId(pool[Math.floor(Math.random() * pool.length)]);
      }
    }, 60);
    return () => clearInterval(timer);
  }, [rolling, candidates, taskIds]);

  const roll = useCallback(() => {
    if (loadStatus !== "ready") {
      alert("กำลังโหลดรายชื่อข้อ รอสักครู่ครับ");
      return;
    }
    if (candidates.length === 0) {
      alert("ไม่พบข้อที่ตรงกับเงื่อนไข ลองปรับตัวกรองดูครับ");
      return;
    }
    setRolling(true);
    setResults([]);

    setTimeout(() => {
      let picked: string[];
      if (mode === "single") {
        picked = [candidates[Math.floor(Math.random() * candidates.length)]];
      } else {
        const size = Math.min(setSize, candidates.length);
        picked = shuffle(candidates).slice(0, size);
      }
      setResults(picked);
      setRolling(false);
      setHistory((prev) => [...picked, ...prev].slice(0, 50));
    }, 900);
  }, [candidates, mode, setSize, loadStatus]);

  const clearHistory = () => {
    if (confirm("ล้างประวัติการสุ่มทั้งหมด?")) {
      setHistory([]);
    }
  };

  const refreshList = () => {
    if (confirm("ดึงรายชื่อข้อใหม่จากเว็บ programming.in.th? (ใช้เวลา ~1 นาที)")) {
      loadTaskList(true);
    }
  };

  return (
    <main className="relative min-h-screen">
      {/* Background atmosphere */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute -top-40 -left-40 h-[600px] w-[600px] rounded-full bg-accent/10 blur-[120px]" />
        <div className="absolute -bottom-40 -right-40 h-[500px] w-[500px] rounded-full bg-accent-warm/10 blur-[140px]" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(201,255,58,1) 1px, transparent 1px), linear-gradient(90deg, rgba(201,255,58,1) 1px, transparent 1px)",
            backgroundSize: "80px 80px",
          }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-16">
        {/* Header */}
        <header className="mb-12 sm:mb-16">
          <div className="mb-6 flex items-center gap-3">
            <div className="h-2 w-2 animate-pulse-soft rounded-full bg-accent" />
            <span className="font-mono text-xs uppercase tracking-[0.3em] text-zinc-500">
              programming.in.th · Random Practice
            </span>
          </div>
          <h1 className="font-display text-5xl font-light leading-[0.95] tracking-tight text-zinc-100 sm:text-7xl md:text-[5.5rem]">
            สุ่มโจทย์
            <br />
            <span className="italic text-accent">programming.in.th</span>
            <span className="text-zinc-700">.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            สุ่มจากคลังโจทย์จริงบน programming.in.th
            ฝึกได้ทั้งระดับเริ่มต้นถึงระดับโอลิมปิก
          </p>
        </header>

        {/* Load status banner */}
        {loadStatus !== "ready" && (
          <section className="mb-8 rounded-xl border border-accent/30 bg-accent/5 p-5">
            {loadStatus === "loading" && (
              <>
                <div className="mb-2 flex items-center gap-3">
                  <div className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                  <span className="font-mono text-xs uppercase tracking-[0.2em] text-accent">
                    กำลังดึงรายชื่อข้อจาก programming.in.th
                  </span>
                </div>
                <div className="mb-2 text-sm text-zinc-400">
                  พบแล้ว {taskIds.length} ข้อ · กำลัง probe ช่วงที่{" "}
                  {loadProgress.done} / {loadProgress.total}
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-ink-line">
                  <div
                    className="h-full bg-accent transition-all duration-500"
                    style={{
                      width: `${(loadProgress.done / loadProgress.total) * 100}%`,
                    }}
                  />
                </div>
                <div className="mt-2 font-mono text-[10px] text-zinc-600">
                  ครั้งแรกใช้เวลานานหน่อย (~30-60 วิ) เก็บไว้ใน localStorage 7 วัน
                </div>
              </>
            )}
            {loadStatus === "error" && (
              <>
                <div className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-accent-warm">
                  โหลดรายชื่อไม่สำเร็จ
                </div>
                <div className="mb-3 text-sm text-zinc-400">
                  ไม่สามารถดึงข้อมูลจาก programming.in.th ได้ ลองอีกครั้งหรือเช็คการเชื่อมต่อ
                </div>
                <button
                  onClick={() => loadTaskList(true)}
                  className="rounded-lg border border-accent bg-accent/10 px-4 py-2 font-mono text-xs uppercase tracking-wider text-accent hover:bg-accent/20"
                >
                  ลองใหม่
                </button>
              </>
            )}
          </section>
        )}

        {/* Stage: ticker + button */}
        <section className="mb-10 rounded-2xl border border-ink-line bg-ink-card/60 p-6 backdrop-blur-sm sm:p-10">
          <div className="grid gap-8 md:grid-cols-[1fr_auto] md:items-center">
            <div className="min-w-0">
              <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
                {rolling ? "กำลังสุ่ม..." : results.length === 0 ? "พร้อมสุ่ม" : "ผลล่าสุด"}
              </div>
              {rolling ? (
                <div className="ticker-num font-display text-6xl font-light tracking-tight text-accent sm:text-8xl">
                  #{tickerId}
                </div>
              ) : results.length > 0 ? (
                <div className="min-w-0">
                  <div className="font-display text-4xl font-light tracking-tight text-zinc-100 sm:text-6xl truncate">
                    {titles[results[0]] || (
                      <span className="text-zinc-500">
                        {loadingTitles.has(results[0]) ? "กำลังโหลด..." : "—"}
                      </span>
                    )}
                  </div>
                  <div className="ticker-num mt-2 font-mono text-2xl font-light text-accent sm:text-3xl">
                    #{results[0]}
                  </div>
                  {results.length > 1 && (
                    <div className="mt-3 text-sm text-zinc-400">
                      ได้ชุดโจทย์ {results.length} ข้อ ดูด้านล่าง
                    </div>
                  )}
                </div>
              ) : (
                <div className="ticker-num font-display text-6xl font-light tracking-tight text-zinc-100 sm:text-8xl">
                  #0000
                </div>
              )}
            </div>

            <button
              onClick={roll}
              disabled={rolling || loadStatus !== "ready"}
              className="group relative h-32 w-32 shrink-0 rounded-full border border-accent/40 bg-accent/5 font-mono text-sm uppercase tracking-widest text-accent transition-all hover:border-accent hover:bg-accent/10 hover:glow-accent disabled:cursor-not-allowed disabled:opacity-30 sm:h-40 sm:w-40"
            >
              <span className="absolute inset-0 flex items-center justify-center">
                <span className={rolling ? "animate-spin-slow" : ""}>
                  {rolling ? "◌" : "ROLL"}
                </span>
              </span>
              <span className="absolute inset-2 rounded-full border border-dashed border-accent/20 group-hover:border-accent/40" />
            </button>
          </div>
        </section>

        {/* Mode + setSize */}
        <section className="mb-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-ink-line bg-ink-card/40 p-5">
            <label className="mb-3 block font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
              โหมด
            </label>
            <div className="flex gap-2">
              <ModeButton active={mode === "single"} onClick={() => setMode("single")}>
                สุ่ม 1 ข้อ
              </ModeButton>
              <ModeButton active={mode === "set"} onClick={() => setMode("set")}>
                สุ่มชุด
              </ModeButton>
            </div>
          </div>
          <div className="rounded-xl border border-ink-line bg-ink-card/40 p-5">
            <label className="mb-3 block font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
              จำนวนข้อในชุด {mode === "single" && "(โหมด สุ่มชุด เท่านั้น)"}
            </label>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={2}
                max={20}
                step={1}
                value={setSize}
                onChange={(e) => setSetSize(Number(e.target.value))}
                disabled={mode !== "set"}
                className="flex-1 accent-accent"
              />
              <span className="ticker-num w-10 text-right font-mono text-lg text-accent">
                {setSize}
              </span>
            </div>
          </div>
        </section>

        {/* Filters */}
        <section className="mb-8 rounded-xl border border-ink-line bg-ink-card/40 p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
              ตัวกรอง · {candidates.length} / {taskIds.length} ข้อ
            </h2>
            <div className="flex gap-3">
              <button
                onClick={refreshList}
                className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 transition hover:text-accent"
                title="ดึงรายชื่อใหม่จาก programming.in.th"
              >
                ↻ รีเฟรช list
              </button>
              <button
                onClick={() => {
                  setSearchQuery("");
                  setRangeMin("");
                  setRangeMax("");
                  setExcludeRecent(true);
                }}
                className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 transition hover:text-accent"
              >
                ↺ รีเซ็ต
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {/* Search */}
            <div>
              <div className="mb-2 text-xs text-zinc-500">
                ค้นหาด้วยชื่อโจทย์หรือรหัส
                <span className="ml-2 text-zinc-700">
                  (ค้นชื่อได้เฉพาะข้อที่โหลดชื่อแล้ว)
                </span>
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="เช่น Grading, Min Max, 0042..."
                className="w-full rounded-lg border border-ink-line bg-ink-deep px-4 py-2.5 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-accent/60 focus:outline-none"
              />
            </div>

            {/* Range filter (optional) */}
            <div>
              <div className="mb-2 text-xs text-zinc-500">
                จำกัดช่วงรหัสข้อ (เว้นว่าง = ทั้งหมด)
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  inputMode="numeric"
                  value={rangeMin}
                  onChange={(e) => setRangeMin(e.target.value.replace(/\D/g, ""))}
                  placeholder="ตั้งแต่"
                  className="w-28 rounded-lg border border-ink-line bg-ink-deep px-3 py-2 font-mono text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-accent/60 focus:outline-none"
                />
                <span className="text-zinc-600">→</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={rangeMax}
                  onChange={(e) => setRangeMax(e.target.value.replace(/\D/g, ""))}
                  placeholder="ถึง"
                  className="w-28 rounded-lg border border-ink-line bg-ink-deep px-3 py-2 font-mono text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-accent/60 focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-1">
              <Toggle
                checked={excludeRecent}
                onChange={() => setExcludeRecent(!excludeRecent)}
              >
                ไม่สุ่มซ้ำกับ 20 ข้อล่าสุด
              </Toggle>
            </div>
          </div>
        </section>

        {/* Results */}
        {results.length > 0 && (
          <section className="mb-8 animate-fade-up">
            <h2 className="mb-4 font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
              {results.length === 1 ? "โจทย์ที่ได้" : `ชุดโจทย์ · ${results.length} ข้อ`}
            </h2>
            <div className="grid gap-3">
              {results.map((id, i) => (
                <ProblemCard
                  key={`${id}-${i}`}
                  id={id}
                  index={i + 1}
                  title={titles[id]}
                  loading={loadingTitles.has(id)}
                  highlighted={results.length > 1}
                />
              ))}
            </div>
          </section>
        )}

        {/* History */}
        {history.length > 0 && (
          <section className="mb-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.3em] text-zinc-500">
                ประวัติการสุ่ม · {history.length} ข้อ
              </h2>
              <button
                onClick={clearHistory}
                className="font-mono text-[10px] uppercase tracking-widest text-zinc-500 transition hover:text-accent-warm"
              >
                ล้างประวัติ
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {history.slice(0, 24).map((id, i) => (
                <a
                  key={`${id}-${i}`}
                  href={getTaskUrl(id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded border border-ink-line bg-ink-card/60 px-2.5 py-1 font-mono text-xs text-zinc-500 transition hover:border-accent/40 hover:text-accent"
                  title={titles[id] || id}
                >
                  #{id}
                  {titles[id] && (
                    <span className="ml-1.5 text-zinc-600">{titles[id]}</span>
                  )}
                </a>
              ))}
              {history.length > 24 && (
                <span className="px-2.5 py-1 font-mono text-xs text-zinc-700">
                  + อีก {history.length - 24} ข้อ
                </span>
              )}
            </div>
          </section>
        )}

        {/* Footer */}
        <footer className="mt-20 border-t border-ink-line pt-8 font-mono text-[11px] text-zinc-600">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="text-zinc-500">PROGRAMMING.IN.TH ROULETTE</span> · ดึงรายชื่อจริงจากเว็บ realtime
            </div>
            <div className="flex flex-wrap gap-4">
              <a
                href="https://programming.in.th/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-accent"
              >
                programming.in.th ↗
              </a>
              <a
                href="https://beta.programming.in.th/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-accent"
              >
                beta ↗
              </a>
            </div>
          </div>
        </footer>
      </div>
    </main>
  );
}

// ----- Components -----

function ModeButton({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 rounded-lg border px-4 py-2.5 text-sm transition ${
        active
          ? "border-accent bg-accent/10 text-accent"
          : "border-ink-line bg-ink-deep text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
      }`}
    >
      {children}
    </button>
  );
}

function Toggle({
  children,
  checked,
  onChange,
}: {
  children: React.ReactNode;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-400 hover:text-zinc-200">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 rounded border-ink-line bg-ink-deep accent-accent"
      />
      {children}
    </label>
  );
}

function ProblemCard({
  id,
  index,
  title,
  loading,
  highlighted,
}: {
  id: string;
  index: number;
  title?: string | null;
  loading: boolean;
  highlighted: boolean;
}) {
  return (
    <div
      className={`group relative grid grid-cols-[auto_1fr_auto] items-center gap-4 rounded-xl border bg-ink-card/40 p-4 transition hover:border-accent/40 sm:gap-5 sm:p-5 ${
        highlighted ? "border-ink-line" : "border-accent/30 glow-accent"
      }`}
    >
      <div className="ticker-num font-mono text-2xl font-light text-zinc-600 sm:text-3xl">
        {String(index).padStart(2, "0")}
      </div>

      <div className="min-w-0">
        <div className="font-display text-xl font-light tracking-tight text-zinc-100 sm:text-2xl truncate">
          {title || (
            <span className="text-zinc-500">
              {loading ? (
                <span className="inline-flex items-center gap-2">
                  <span className="h-1 w-1 animate-pulse-soft rounded-full bg-zinc-500" />
                  กำลังโหลดชื่อ...
                </span>
              ) : (
                "—"
              )}
            </span>
          )}
        </div>
        <div className="ticker-num mt-0.5 font-mono text-sm text-accent">#{id}</div>
      </div>

      <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
        <a
          href={getTaskUrl(id)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-ink-line bg-ink-deep px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-zinc-400 transition hover:border-accent hover:text-accent"
        >
          เปิด ↗
        </a>
        <a
          href={getBetaTaskUrl(id)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-ink-line bg-ink-deep/50 px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-zinc-500 transition hover:border-zinc-600 hover:text-zinc-300"
        >
          beta ↗
        </a>
      </div>
    </div>
  );
}

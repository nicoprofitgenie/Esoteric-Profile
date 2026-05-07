import { useMemo, useState } from "react";
import {
  useGetMyCalendar,
  useGetMyCalendarWindow,
  getGetMyCalendarWindowQueryKey,
  useGetMyProfile,
  useUpsertMyProfile,
  getGetMyProfileQueryKey,
  type CalendarDay,
  type SacredWindow,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  format,
  addDays,
  subDays,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  addMonths,
  subMonths,
  parseISO,
} from "date-fns";
import {
  Loader2,
  ChevronLeft,
  ChevronRight,
  Moon,
  AlertTriangle,
  BookOpen,
  Sun,
  Hash,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Droplet,
  Flame,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type View = "week" | "month" | "table";

type SelectedWindow = {
  date: string;
  kind: "sacred" | "compound" | "birth-echo" | "new-moon" | "full-moon" | "daily";
  name?: string;
};

function inferKind(windowName: string): SelectedWindow["kind"] {
  const n = windowName.toLowerCase();
  if (n.includes("compound")) return "compound";
  if (n.includes("birth date echo")) return "birth-echo";
  if (n.includes("new moon")) return "new-moon";
  if (n.includes("full moon")) return "full-moon";
  return "sacred";
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const VITALITY_LABEL: Record<CalendarDay["vitalityWindow"], string> = {
  neutral: "Neutral",
  conserve: "Conserve",
  "peak-conserve": "Peak Conserve",
  release: "Release",
};

const VITALITY_RECOMMENDATION: Record<CalendarDay["vitalityWindow"], string> = {
  neutral: "Free flow — no special vitality guidance for today.",
  conserve:
    "Conserve vitality — the moon is gathering. Favour stillness, depth, and inward practice.",
  "peak-conserve":
    "Peak conservation window — the Full Moon is at its tide. Hold inward; avoid over-spending energy.",
  release:
    "Release supported — the waning moon invites letting go, expression, and outward flow.",
};

const VITALITY_BADGE: Record<CalendarDay["vitalityWindow"], string> = {
  neutral: "bg-muted/40 text-muted-foreground border-border/50",
  conserve: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  "peak-conserve": "bg-amber-400/25 text-amber-200 border-amber-400/40",
  release: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

// Droplet for "conserve", flame for "peak-conserve". Nothing for
// "release"/"neutral" so the surface stays quiet on those days.
function CellVitalityIcon({
  window,
}: {
  window: CalendarDay["vitalityWindow"];
}) {
  if (window === "conserve") {
    return (
      <div
        className="w-5 h-5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center justify-center"
        title="Vitality: Conserve"
      >
        <Droplet size={11} />
      </div>
    );
  }
  if (window === "peak-conserve") {
    return (
      <div
        className="w-5 h-5 rounded bg-amber-400/25 text-amber-100 border border-amber-400/40 flex items-center justify-center"
        title="Vitality: Peak Conserve"
      >
        <Flame size={11} />
      </div>
    );
  }
  return null;
}

// Directional moon disc. Cardinals (New, Full, First/Last Quarter) are
// rendered as deterministic shapes; intermediate phases use a two-arc
// terminator so the lit/dark split bulges toward the correct side.
const MOON_DARK = "rgb(15 23 42 / 0.9)";
const MOON_LIT = "rgb(248 250 252 / 0.85)";
const MOON_STROKE = "rgb(120 113 108 / 0.5)";

export type MoonPhaseKind =
  | "new"
  | "waxing-crescent"
  | "first-quarter"
  | "waxing-gibbous"
  | "full"
  | "waning-gibbous"
  | "last-quarter"
  | "waning-crescent";

export function classifyPhase(angle: number): MoonPhaseKind {
  const phi = ((angle % 360) + 360) % 360;
  const TOL = 1;
  if (phi < TOL || phi >= 360 - TOL) return "new";
  if (Math.abs(phi - 180) < TOL) return "full";
  if (Math.abs(phi - 90) < TOL) return "first-quarter";
  if (Math.abs(phi - 270) < TOL) return "last-quarter";
  if (phi < 90) return "waxing-crescent";
  if (phi < 180) return "waxing-gibbous";
  if (phi < 270) return "waning-gibbous";
  return "waning-crescent";
}

export function MoonGlyph({
  angle,
  size = 16,
  className,
}: {
  angle: number;
  size?: number;
  className?: string;
}) {
  const r = 14;
  const phi = ((angle % 360) + 360) % 360;
  const kind = classifyPhase(angle);

  let lit: React.ReactNode = null;
  if (kind === "new") {
    lit = null;
  } else if (kind === "full") {
    lit = <circle cx="16" cy="16" r={r} fill={MOON_LIT} />;
  } else if (kind === "first-quarter") {
    // Right half lit.
    lit = <path d={`M16,2 A${r},${r} 0 0 1 16,30 Z`} fill={MOON_LIT} />;
  } else if (kind === "last-quarter") {
    // Left half lit.
    lit = <path d={`M16,2 A${r},${r} 0 0 0 16,30 Z`} fill={MOON_LIT} />;
  } else {
    // Crescent / gibbous via two-arc terminator. The outer arc traces
    // the lit limb (right for waxing, left for waning); the inner
    // ellipse arc forms the terminator.
    const xRadius = Math.abs(r * Math.cos((phi * Math.PI) / 180));
    const outerSweep = phi < 180 ? 1 : 0;
    const innerSweep = phi > 90 && phi < 270 ? 1 : 0;
    const d = `M16,2 a${r},${r} 0 0,${outerSweep} 0,${2 * r} a${xRadius},${r} 0 0,${innerSweep} 0,-${2 * r} z`;
    lit = <path d={d} fill={MOON_LIT} />;
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
      data-phase={kind}
    >
      <circle
        cx="16"
        cy="16"
        r={r}
        fill={MOON_DARK}
        stroke={MOON_STROKE}
        strokeWidth="1"
      />
      {lit}
    </svg>
  );
}

function DirectionArrow({
  direction,
  className,
}: {
  direction: CalendarDay["phaseDirection"];
  className?: string;
}) {
  if (direction === "none") return null;
  // Pure horizontal: → for waxing (growing), ← for waning (shrinking).
  const Icon = direction === "waxing" ? ArrowRight : ArrowLeft;
  return (
    <Icon
      size={12}
      className={className ?? "text-muted-foreground"}
      aria-label={direction === "waxing" ? "Waxing" : "Waning"}
    />
  );
}

export default function CalendarPage() {
  const queryClient = useQueryClient();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<View>("week");
  const [tableSort, setTableSort] = useState<{
    key: "date" | "score";
    dir: "asc" | "desc";
  }>({ key: "date", dir: "asc" });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedWindow, setSelectedWindow] = useState<SelectedWindow | null>(
    null,
  );

  const profileQuery = useGetMyProfile();
  const profile = profileQuery.data?.profile ?? null;
  const vitalityEnabled = profile?.vitalityGuidanceEnabled === true;
  // `null` means the user has never been asked. We surface the inline
  // prompt only once the profile has loaded so we don't flash the card
  // on top of an empty page.
  const showVitalityPrompt =
    !!profile && profile.vitalityGuidanceEnabled === null;

  const upsertProfile = useUpsertMyProfile();
  const savePrompt = async (answer: boolean) => {
    if (!profile) return;
    try {
      await upsertProfile.mutateAsync({
        data: {
          dailyName: profile.dailyName,
          birthDate: profile.birthDate,
          birthTime: profile.birthTime,
          birthHasTime: profile.birthHasTime,
          birthLat: profile.birthLat,
          birthLon: profile.birthLon,
          birthTimezone: profile.birthTimezone,
          birthLocationName: profile.birthLocationName,
          vitalityGuidanceEnabled: answer,
        },
      });
      // Refresh the cached profile so this component re-renders with the
      // new flag and the inline card disappears.
      await queryClient.invalidateQueries({
        queryKey: getGetMyProfileQueryKey(),
      });
    } catch (err) {
      // Soft-fail: keep the card visible so the user can retry. Logging
      // to console rather than surfacing a toast keeps the UI quiet for
      // an interaction the user can simply repeat.
      console.error("Failed to save vitality preference", err);
    }
  };

  const windowQuery = useGetMyCalendarWindow(
    selectedWindow
      ? {
          date: selectedWindow.date,
          kind: selectedWindow.kind,
          ...(selectedWindow.name ? { name: selectedWindow.name } : {}),
        }
      : { date: "1970-01-01", kind: "daily" },
    {
      query: {
        enabled: !!selectedWindow,
        queryKey: selectedWindow
          ? getGetMyCalendarWindowQueryKey({
              date: selectedWindow.date,
              kind: selectedWindow.kind,
              ...(selectedWindow.name ? { name: selectedWindow.name } : {}),
            })
          : ["calendar-window-disabled"],
      },
    },
  );

  // Compute the visible date range for the chosen view. Table view is
  // anchored to a fixed forward 30-day window from today so users get a
  // forecast list rather than a navigable strip.
  const { rangeStart, rangeEnd, gridDates, monthStart, monthEnd } =
    useMemo(() => {
      if (view === "table") {
        const start = new Date();
        const end = addDays(start, 29);
        const dates: Date[] = [];
        for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
          dates.push(new Date(d));
        }
        return {
          rangeStart: start,
          rangeEnd: end,
          gridDates: dates,
          monthStart: start,
          monthEnd: end,
        };
      }
      if (view === "week") {
        const start = startOfWeek(currentDate, { weekStartsOn: 0 });
        const end = endOfWeek(currentDate, { weekStartsOn: 0 });
        const dates: Date[] = [];
        for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
          dates.push(new Date(d));
        }
        return {
          rangeStart: start,
          rangeEnd: end,
          gridDates: dates,
          monthStart: start,
          monthEnd: end,
        };
      }
      // Month view: anchored to the first/last week containing this month so
      // the grid aligns to weekdays (true calendar month, not a 28-day strip).
      const mStart = startOfMonth(currentDate);
      const mEnd = endOfMonth(currentDate);
      const gridStart = startOfWeek(mStart, { weekStartsOn: 0 });
      const gridEnd = endOfWeek(mEnd, { weekStartsOn: 0 });
      const dates: Date[] = [];
      for (let d = new Date(gridStart); d <= gridEnd; d = addDays(d, 1)) {
        dates.push(new Date(d));
      }
      return {
        rangeStart: gridStart,
        rangeEnd: gridEnd,
        gridDates: dates,
        monthStart: mStart,
        monthEnd: mEnd,
      };
    }, [currentDate, view]);

  const startStr = format(rangeStart, "yyyy-MM-dd");
  const endStr = format(rangeEnd, "yyyy-MM-dd");

  const { data: calendar, isLoading } = useGetMyCalendar({
    start: startStr,
    end: endStr,
  });

  const dayMap = useMemo(() => {
    const m = new Map<string, CalendarDay>();
    calendar?.days?.forEach((d) => m.set(d.date, d));
    return m;
  }, [calendar]);

  const navigate = (direction: "prev" | "next") => {
    if (view === "week") {
      setCurrentDate(
        direction === "next" ? addDays(currentDate, 7) : subDays(currentDate, 7),
      );
    } else if (view === "month") {
      setCurrentDate(
        direction === "next"
          ? addMonths(currentDate, 1)
          : subMonths(currentDate, 1),
      );
    }
    // Table view is fixed to "next 30 days from today" — nav has no effect.
  };

  const dayDetails = selectedDay ? dayMap.get(selectedDay) : undefined;

  const headerLabel =
    view === "week"
      ? `${format(rangeStart, "MMM d")} – ${format(rangeEnd, "MMM d, yyyy")}`
      : view === "month"
        ? format(monthStart, "MMMM yyyy")
        : `Next 30 days`;

  const renderCell = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    const day = dayMap.get(dateStr);
    const isToday = dateStr === format(new Date(), "yyyy-MM-dd");
    const inMonth =
      view === "week" ? true : date >= monthStart && date <= monthEnd;

    // Mobile cells get a tighter min-height; desktop keeps the roomy
    // 110px so detail badges can breathe.
    const cellSizing =
      "min-h-[88px] sm:min-h-[110px] p-1.5 sm:p-3";

    if (!day) {
      return (
        <div
          key={dateStr}
          className={`relative ${cellSizing} border border-border/30 rounded-lg bg-background/30 ${inMonth ? "" : "opacity-30"}`}
        >
          <span className="text-[11px] sm:text-xs text-muted-foreground">
            {format(date, "d")}
          </span>
        </div>
      );
    }

    return (
      <div
        key={dateStr}
        onClick={() => setSelectedDay(dateStr)}
        className={`
          relative ${cellSizing} border rounded-xl cursor-pointer flex flex-col gap-1
          transition-all duration-300 hover:bg-card hover:border-primary/30 group
          ${day.mercuryRetrograde ? "overflow-hidden" : ""}
          ${inMonth ? "bg-card/40 border-border/50" : "bg-background/30 border-border/20 opacity-60"}
          ${isToday ? "ring-1 ring-primary border-primary/50" : ""}
        `}
      >
        {day.mercuryRetrograde && (
          <div
            className="absolute inset-0 opacity-10 pointer-events-none"
            style={{
              backgroundImage:
                "repeating-linear-gradient(45deg, transparent, transparent 10px, currentColor 10px, currentColor 12px)",
              color: "var(--color-primary)",
            }}
          />
        )}

        {/* Header: date number + score chip on the right. */}
        <div className="flex items-center justify-between gap-1 z-10 relative">
          <span
            className={`text-[11px] sm:text-sm font-medium leading-none ${isToday ? "text-primary" : "text-foreground"}`}
          >
            {view === "week" ? format(date, "EEE d") : format(date, "d")}
          </span>
          <span
            className="text-[9px] sm:text-[10px] font-medium tabular-nums text-foreground bg-background/60 border border-border rounded-full px-1.5 py-0.5 leading-none"
            title={`Resonance ${day.dailyScore}`}
          >
            {day.dailyScore}
          </span>
        </div>

        {/* Moon row: glyph + direction + sign label, all flowing below the header. */}
        <div
          className="flex items-center gap-1 z-10 relative min-w-0"
          title={`${day.lunarPhase} (${day.illuminationPct}% lit)`}
        >
          <MoonGlyph angle={day.lunarPhaseAngle} size={14} />
          <DirectionArrow direction={day.phaseDirection} />
          <span className="text-[8px] sm:text-[10px] text-muted-foreground tracking-widest uppercase truncate min-w-0">
            {day.moonSign}
          </span>
        </div>

        {/* Phase name only in week view; cells are too tight in month view. */}
        {view === "week" && (
          <div
            className="z-10 relative text-[9px] sm:text-[10px] text-foreground/80 truncate"
            title={day.lunarPhase}
          >
            {day.lunarPhase}{" "}
            <span className="text-muted-foreground tabular-nums">
              · {day.illuminationPct}%
            </span>
          </div>
        )}

        {/* Badge row pushed to the bottom of the cell with mt-auto. */}
        <div className="mt-auto pt-1 flex flex-wrap gap-0.5 sm:gap-1 z-10 relative">
          {vitalityEnabled && <CellVitalityIcon window={day.vitalityWindow} />}
          {day.sacredWindows.length > 0 && (
            <div
              className="w-4 h-4 sm:w-5 sm:h-5 rounded bg-primary/20 text-primary flex items-center justify-center text-[9px] sm:text-[10px] font-bold"
              title={`${day.sacredWindows.length} Sacred Windows`}
            >
              ★{day.sacredWindows.length}
            </div>
          )}
          {day.eclipseWindow && (
            <div
              className="w-4 h-4 sm:w-5 sm:h-5 rounded bg-purple-500/20 text-purple-400 flex items-center justify-center"
              title="Eclipse Window"
            >
              <Moon size={10} />
            </div>
          )}
          {/New Moon/i.test(day.lunarPhase) && (
            <div
              className="w-4 h-4 sm:w-5 sm:h-5 rounded bg-slate-700/60 text-slate-200 flex items-center justify-center"
              title="New Moon"
            >
              <Moon size={10} />
            </div>
          )}
          {/Full Moon/i.test(day.lunarPhase) && (
            <div
              className="w-4 h-4 sm:w-5 sm:h-5 rounded bg-amber-200/30 text-amber-100 flex items-center justify-center"
              title="Full Moon"
            >
              <Sun size={10} />
            </div>
          )}
          {day.birthEcho && (
            <div
              className="w-4 h-4 sm:w-5 sm:h-5 rounded bg-emerald-500/20 text-emerald-400 flex items-center justify-center"
              title={`Birth date echo: ${day.birthEcho}`}
            >
              <RotateCcw size={10} />
            </div>
          )}
          {day.compoundHarmonic && (
            <div
              className="w-4 h-4 sm:w-5 sm:h-5 rounded bg-sky-500/20 text-sky-400 flex items-center justify-center"
              title={`Compound harmonic: ${day.compoundHarmonic}`}
            >
              <Hash size={10} />
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderTableView = () => {
    const toggleSort = (key: "date" | "score") => {
      setTableSort((prev) =>
        prev.key === key
          ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
          : { key, dir: key === "date" ? "asc" : "desc" },
      );
    };
    const sortedDates = [...gridDates].sort((a, b) => {
      if (tableSort.key === "date") {
        const cmp = a.getTime() - b.getTime();
        return tableSort.dir === "asc" ? cmp : -cmp;
      }
      // Score: missing days sort last regardless of direction.
      const sa = dayMap.get(format(a, "yyyy-MM-dd"))?.dailyScore;
      const sb = dayMap.get(format(b, "yyyy-MM-dd"))?.dailyScore;
      if (sa == null && sb == null) return 0;
      if (sa == null) return 1;
      if (sb == null) return -1;
      const cmp = sa - sb;
      return tableSort.dir === "asc" ? cmp : -cmp;
    });
    const SortIcon = ({ active }: { active: boolean }) =>
      !active ? null : tableSort.dir === "asc" ? (
        <ArrowUp size={11} className="inline ml-1" />
      ) : (
        <ArrowDown size={11} className="inline ml-1" />
      );
    return (
    <div className="rounded-xl border border-border/60 overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[140px]">
              <button
                type="button"
                className="hover:text-foreground"
                onClick={() => toggleSort("date")}
              >
                Date
                <SortIcon active={tableSort.key === "date"} />
              </button>
            </TableHead>
            <TableHead>Moon</TableHead>
            <TableHead>Direction</TableHead>
            <TableHead className="hidden sm:table-cell">Sign</TableHead>
            {vitalityEnabled && <TableHead>Vitality</TableHead>}
            <TableHead className="hidden lg:table-cell">
              Sacred Windows
            </TableHead>
            <TableHead className="hidden md:table-cell">Markers</TableHead>
            <TableHead className="text-right">
              <button
                type="button"
                className="hover:text-foreground"
                onClick={() => toggleSort("score")}
              >
                Score
                <SortIcon active={tableSort.key === "score"} />
              </button>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedDates.map((date) => {
            const dateStr = format(date, "yyyy-MM-dd");
            const day = dayMap.get(dateStr);
            const isToday = dateStr === format(new Date(), "yyyy-MM-dd");
            const sacredNames =
              day?.sacredWindows
                .map((w) => w.name)
                .filter(Boolean)
                .join(", ") ?? "";
            const sacredNamesTrunc =
              sacredNames.length > 60
                ? `${sacredNames.slice(0, 57)}…`
                : sacredNames;
            return (
              <TableRow
                key={dateStr}
                onClick={() => day && setSelectedDay(dateStr)}
                className={`cursor-pointer ${isToday ? "bg-primary/5" : ""}`}
              >
                <TableCell className="font-medium">
                  <div className="flex flex-col">
                    <span
                      className={isToday ? "text-primary" : "text-foreground"}
                    >
                      {format(date, "EEE, MMM d")}
                    </span>
                    {isToday && (
                      <span className="text-[10px] uppercase tracking-widest text-primary/70">
                        Today
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                  {day ? (
                    <div className="flex items-center gap-2">
                      <MoonGlyph angle={day.lunarPhaseAngle} size={14} />
                      <span className="text-sm">
                        {day.lunarPhase}{" "}
                        <span className="text-muted-foreground tabular-nums">
                          ({day.illuminationPct}%)
                        </span>
                      </span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  {day ? (
                    <div className="flex items-center gap-1.5 text-sm capitalize text-muted-foreground">
                      <DirectionArrow
                        direction={day.phaseDirection}
                        className="text-muted-foreground"
                      />
                      {day.phaseDirection === "none"
                        ? "—"
                        : day.phaseDirection}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="hidden sm:table-cell text-muted-foreground">
                  {day?.moonSign ?? "—"}
                </TableCell>
                {vitalityEnabled && (
                  <TableCell>
                    {day && (
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${VITALITY_BADGE[day.vitalityWindow]}`}
                      >
                        {VITALITY_LABEL[day.vitalityWindow]}
                      </span>
                    )}
                  </TableCell>
                )}
                <TableCell className="hidden lg:table-cell text-xs text-muted-foreground max-w-[260px]">
                  {day?.sacredWindows.length ? (
                    <div className="flex flex-col">
                      <span className="text-primary text-[11px] font-medium">
                        ★ {day.sacredWindows.length}
                      </span>
                      <span className="truncate" title={sacredNames}>
                        {sacredNamesTrunc}
                      </span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground/50">—</span>
                  )}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  <div className="flex flex-wrap gap-1 items-center">
                    {day?.eclipseWindow && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300"
                        title="Eclipse window"
                      >
                        Eclipse
                      </span>
                    )}
                    {day?.mercuryRetrograde && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300"
                        title="Mercury Retrograde"
                      >
                        ℞
                      </span>
                    )}
                    {day?.birthEcho && (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300"
                        title={day.birthEcho}
                      >
                        <RotateCcw size={10} /> Echo
                      </span>
                    )}
                    {day?.compoundHarmonic && (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300"
                        title={day.compoundHarmonic}
                      >
                        <Hash size={10} /> Harmonic
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums font-medium">
                  {day?.dailyScore ?? "—"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
    );
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-1000 pb-20">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-serif text-foreground">The Calendar</h1>
          <p className="text-muted-foreground font-light text-sm mt-1">
            Energetic weather and sacred timing.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center bg-card border border-border rounded-lg p-1">
            <Button
              variant="ghost"
              size="sm"
              className={`h-7 px-3 text-xs ${view === "week" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
              onClick={() => setView("week")}
            >
              Week
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={`h-7 px-3 text-xs ${view === "month" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
              onClick={() => setView("month")}
            >
              Month
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={`h-7 px-3 text-xs ${view === "table" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
              onClick={() => setView("table")}
            >
              Table
            </Button>
          </div>

          {view !== "table" && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => navigate("prev")}
              >
                <ChevronLeft size={16} />
              </Button>
              <div className="px-3 text-sm text-muted-foreground tabular-nums min-w-[10rem] text-center">
                {headerLabel}
              </div>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => navigate("next")}
              >
                <ChevronRight size={16} />
              </Button>
            </div>
          )}
          {view === "table" && (
            <div className="text-sm text-muted-foreground tabular-nums">
              {headerLabel}
            </div>
          )}
        </div>
      </div>

      {showVitalityPrompt && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
          <div className="text-sm space-y-1">
            <p className="font-medium text-foreground flex items-center gap-2">
              <Sparkles size={14} className="text-primary" />
              Show vitality guidance on your calendar?
            </p>
            <p className="text-xs text-muted-foreground font-light max-w-xl">
              Marks each day as Conserve, Release, or Neutral following the
              Taoist and Tantric reading of the lunar tide. You can change
              this any time from Settings.
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => savePrompt(false)}
              disabled={upsertProfile.isPending}
            >
              No thanks
            </Button>
            <Button
              size="sm"
              onClick={() => savePrompt(true)}
              disabled={upsertProfile.isPending}
            >
              Yes, show me
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : view === "table" ? (
        renderTableView()
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-1 sm:gap-2 px-1 text-[9px] sm:text-[10px] tracking-widest uppercase text-muted-foreground">
            {WEEKDAYS.map((d) => (
              <div key={d} className="text-center">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {gridDates.map(renderCell)}
          </div>
        </div>
      )}

      <Dialog
        open={!!selectedDay}
        onOpenChange={(open) => !open && setSelectedDay(null)}
      >
        <DialogContent className="sm:max-w-md bg-card border-border">
          {dayDetails && (
            <>
              <DialogHeader className="mb-4">
                <div className="text-xs tracking-widest uppercase text-muted-foreground mb-1">
                  Resonance {dayDetails.dailyScore}
                </div>
                <DialogTitle className="text-2xl font-serif text-foreground">
                  {format(parseISO(dayDetails.date), "EEEE, MMMM do")}
                </DialogTitle>
                <DialogDescription className="flex items-center gap-3 pt-2 flex-wrap">
                  <span className="px-2 py-0.5 bg-secondary/50 rounded text-xs">
                    {dayDetails.moonSign} Moon
                  </span>
                  <span className="px-2 py-0.5 bg-secondary/50 rounded text-xs flex items-center gap-1.5">
                    <MoonGlyph angle={dayDetails.lunarPhaseAngle} size={12} />
                    {dayDetails.lunarPhase}
                    <DirectionArrow direction={dayDetails.phaseDirection} />
                    <span className="text-muted-foreground tabular-nums">
                      {dayDetails.illuminationPct}% lit
                    </span>
                  </span>
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6">
                {vitalityEnabled && (
                  <div
                    className={`flex items-start gap-2 p-3 rounded-lg border text-xs leading-relaxed ${VITALITY_BADGE[dayDetails.vitalityWindow]}`}
                  >
                    <Sparkles size={14} className="mt-0.5 shrink-0" />
                    <div>
                      <div className="font-medium uppercase tracking-wider text-[10px] mb-1">
                        Vitality · {VITALITY_LABEL[dayDetails.vitalityWindow]}
                      </div>
                      <p>{VITALITY_RECOMMENDATION[dayDetails.vitalityWindow]}</p>
                    </div>
                  </div>
                )}

                {(dayDetails.mercuryRetrograde || dayDetails.eclipseWindow) && (
                  <div className="flex flex-wrap gap-2 border-b border-border/50 pb-4">
                    {dayDetails.mercuryRetrograde && (
                      <span className="px-2.5 py-1 text-xs font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20 rounded-md flex items-center gap-1.5">
                        <AlertTriangle size={12} /> Mercury Retrograde
                      </span>
                    )}
                    {dayDetails.eclipseWindow && (
                      <span className="px-2.5 py-1 text-xs font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded-md">
                        Eclipse Window
                      </span>
                    )}
                  </div>
                )}

                {dayDetails.sacredWindows.length > 0 ? (
                  <div className="space-y-4">
                    <h4 className="text-xs tracking-widest uppercase text-primary/80 font-medium">
                      Sacred Windows
                    </h4>
                    <div className="space-y-3">
                      {dayDetails.sacredWindows.map((w: SacredWindow, i: number) => (
                        <button
                          key={i}
                          onClick={() =>
                            setSelectedWindow({
                              date: dayDetails.date,
                              kind: inferKind(w.name),
                              name: w.name,
                            })
                          }
                          className="w-full text-left p-3 bg-primary/5 border border-primary/10 rounded-lg hover:bg-primary/10 hover:border-primary/30 transition-colors group"
                        >
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-medium text-sm text-foreground flex items-center gap-2">
                              {w.name}
                              <BookOpen
                                size={12}
                                className="text-primary/60 group-hover:text-primary"
                              />
                            </span>
                            <span className="text-[10px] uppercase text-primary border border-primary/20 px-1.5 rounded">
                              {w.intensity}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {w.description}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground italic py-4">
                    No major sacred windows open on this day.
                  </div>
                )}

                <div className="pt-4 border-t border-border/50 text-center space-y-2">
                  <Button
                    variant="ghost"
                    className="text-primary hover:text-primary/80 hover:bg-primary/10 w-full"
                    onClick={() =>
                      setSelectedWindow({ date: dayDetails.date, kind: "daily" })
                    }
                  >
                    Read this day's reflection
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!selectedWindow}
        onOpenChange={(open) => !open && setSelectedWindow(null)}
      >
        <DialogContent className="sm:max-w-lg bg-card border-border max-h-[85vh] overflow-y-auto">
          <DialogHeader className="mb-2">
            <div className="text-xs tracking-widest uppercase text-muted-foreground mb-1">
              {selectedWindow?.kind?.replace("-", " ")} window
            </div>
            <DialogTitle className="text-2xl font-serif text-foreground">
              {windowQuery.data?.name ?? selectedWindow?.name ?? "Reading"}
            </DialogTitle>
            {selectedWindow && (
              <DialogDescription className="text-xs text-muted-foreground">
                {format(parseISO(selectedWindow.date), "EEEE, MMMM d")}
                {windowQuery.data && (
                  <>
                    {" • "}
                    <span className="text-primary uppercase tracking-wider">
                      {windowQuery.data.intensity}
                    </span>
                    {" • "}
                    {windowQuery.data.wordCount} words
                  </>
                )}
              </DialogDescription>
            )}
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {windowQuery.isLoading && (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            )}
            {windowQuery.isError && (
              <p className="text-sm text-destructive">
                Could not load this window's reading. Please try again.
              </p>
            )}
            {windowQuery.data?.body
              ?.split(/\n{2,}/)
              .map((p: string) => p.trim())
              .filter(Boolean)
              .map((paragraph: string, i: number) => (
                <p
                  key={i}
                  className="text-foreground/90 font-light leading-relaxed text-[0.95rem]"
                >
                  {paragraph}
                </p>
              ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

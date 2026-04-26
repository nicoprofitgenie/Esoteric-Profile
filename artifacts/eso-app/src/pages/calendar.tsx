import { useMemo, useState } from "react";
import {
  useGetMyCalendar,
  useGetMyCalendarWindow,
  getGetMyCalendarWindowQueryKey,
  type CalendarDay,
  type SacredWindow,
} from "@workspace/api-client-react";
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
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

type View = "week" | "month";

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

export default function CalendarPage() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState<View>("week");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedWindow, setSelectedWindow] = useState<SelectedWindow | null>(
    null,
  );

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

  // Compute the visible date range for the chosen view.
  const { rangeStart, rangeEnd, gridDates, monthStart, monthEnd } =
    useMemo(() => {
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
    } else {
      setCurrentDate(
        direction === "next"
          ? addMonths(currentDate, 1)
          : subMonths(currentDate, 1),
      );
    }
  };

  const dayDetails = selectedDay ? dayMap.get(selectedDay) : undefined;

  const headerLabel =
    view === "week"
      ? `${format(rangeStart, "MMM d")} – ${format(rangeEnd, "MMM d, yyyy")}`
      : format(monthStart, "MMMM yyyy");

  const renderCell = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    const day = dayMap.get(dateStr);
    const isToday = dateStr === format(new Date(), "yyyy-MM-dd");
    const inMonth =
      view === "week" ? true : date >= monthStart && date <= monthEnd;

    if (!day) {
      return (
        <div
          key={dateStr}
          className={`relative min-h-[110px] p-2 border border-border/30 rounded-lg bg-background/30 ${inMonth ? "" : "opacity-30"}`}
        >
          <span className="text-xs text-muted-foreground">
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
          relative min-h-[110px] p-3 border rounded-xl cursor-pointer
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

        <div className="flex justify-between items-start z-10 relative">
          <div className="flex flex-col">
            <span
              className={`text-sm font-medium ${isToday ? "text-primary" : "text-foreground"}`}
            >
              {view === "week" ? format(date, "EEE d") : format(date, "d")}
            </span>
            <span className="text-[10px] text-muted-foreground tracking-widest uppercase mt-0.5">
              {day.moonSign}
            </span>
          </div>

          <div className="flex items-center gap-1.5" title={day.lunarPhase}>
            <div className="w-4 h-4 rounded-full border border-border relative overflow-hidden bg-background">
              <div
                className="absolute inset-0 bg-primary/40"
                style={{ opacity: day.lunarPhaseAngle / 360 }}
              />
            </div>
          </div>
        </div>

        <div className="absolute bottom-3 right-3 w-8 h-8 rounded-full border border-border flex items-center justify-center bg-background/50 backdrop-blur-sm z-10">
          <span className="text-[10px] font-medium text-foreground">
            {day.dailyScore}
          </span>
        </div>

        <div className="absolute bottom-3 left-3 flex flex-wrap gap-1 z-10 max-w-[60%]">
          {day.sacredWindows.length > 0 && (
            <div
              className="w-5 h-5 rounded bg-primary/20 text-primary flex items-center justify-center text-[10px] font-bold"
              title={`${day.sacredWindows.length} Sacred Windows`}
            >
              ★{day.sacredWindows.length}
            </div>
          )}
          {day.eclipseWindow && (
            <div
              className="w-5 h-5 rounded bg-purple-500/20 text-purple-400 flex items-center justify-center"
              title="Eclipse Window"
            >
              <Moon size={12} />
            </div>
          )}
          {/New Moon/i.test(day.lunarPhase) && (
            <div
              className="w-5 h-5 rounded bg-slate-700/60 text-slate-200 flex items-center justify-center"
              title="New Moon"
            >
              <Moon size={12} />
            </div>
          )}
          {/Full Moon/i.test(day.lunarPhase) && (
            <div
              className="w-5 h-5 rounded bg-amber-200/30 text-amber-100 flex items-center justify-center"
              title="Full Moon"
            >
              <Sun size={12} />
            </div>
          )}
          {day.birthEcho && (
            <div
              className="w-5 h-5 rounded bg-emerald-500/20 text-emerald-400 flex items-center justify-center"
              title={`Birth date echo: ${day.birthEcho}`}
            >
              <RotateCcw size={11} />
            </div>
          )}
          {day.compoundHarmonic && (
            <div
              className="w-5 h-5 rounded bg-sky-500/20 text-sky-400 flex items-center justify-center"
              title={`Compound harmonic: ${day.compoundHarmonic}`}
            >
              <Hash size={11} />
            </div>
          )}
        </div>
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
          </div>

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
        </div>
      </div>

      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-2 px-1 text-[10px] tracking-widest uppercase text-muted-foreground">
            {WEEKDAYS.map((d) => (
              <div key={d} className="text-center">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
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
                <DialogDescription className="flex items-center gap-3 pt-2">
                  <span className="px-2 py-0.5 bg-secondary/50 rounded text-xs">
                    {dayDetails.moonSign} Moon
                  </span>
                  <span className="px-2 py-0.5 bg-secondary/50 rounded text-xs">
                    {dayDetails.lunarPhase}
                  </span>
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6">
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

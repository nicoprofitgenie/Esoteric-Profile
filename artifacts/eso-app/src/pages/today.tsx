import { useState } from "react";
import {
  useGetMyProfile,
  useGetMyDaily,
  getGetMyDailyQueryKey,
} from "@workspace/api-client-react";
import { format } from "date-fns";
import { Loader2, Info, ChevronDown, ChevronRight } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Return today's calendar date (YYYY-MM-DD) as it reads in the supplied
 * IANA timezone. Using `toISOString` would key off UTC and could be off-by-one
 * for users east or west of UTC.
 */
function todayInZone(timeZone: string): string {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return fmt.format(new Date());
  } catch {
    return new Date().toISOString().split("T")[0]!;
  }
}

export default function Today() {
  const [whyOpen, setWhyOpen] = useState(false);
  const { data: profileEnv, isLoading: isProfileLoading } = useGetMyProfile();
  const profile = profileEnv?.profile;

  const tz =
    profile?.birthTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const todayStr = todayInZone(tz);

  const { data: daily, isLoading: isDailyLoading, error } = useGetMyDaily(
    { date: todayStr, tz },
    {
      query: {
        enabled: !!profile,
        queryKey: getGetMyDailyQueryKey({ date: todayStr, tz }),
      },
    },
  );

  if (isProfileLoading || isDailyLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="text-sm font-medium tracking-widest uppercase text-muted-foreground">CALCULATING RESONANCE</p>
        </div>
      </div>
    );
  }

  if (error || !daily) {
    return (
      <div className="p-8 text-center bg-destructive/10 border border-destructive/20 rounded-xl">
        <p className="text-destructive font-medium">Unable to calculate daily resonance. Please try again later.</p>
      </div>
    );
  }

  const ringColors = {
    low: "text-muted-foreground stroke-muted-foreground",
    medium: "text-primary/70 stroke-primary/70",
    high: "text-primary stroke-primary drop-shadow-[0_0_8px_rgba(217,159,38,0.5)]"
  };

  const activeRingClass = ringColors[daily.ring as keyof typeof ringColors] || ringColors.medium;

  return (
    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-1000 pb-20">
      <header className="space-y-2 text-center md:text-left">
        <h1 className="text-sm font-medium tracking-widest uppercase text-muted-foreground">Today's Resonance</h1>
        <p className="text-lg text-foreground font-serif">
          {format(new Date(daily.date + "T00:00:00"), "EEEE, MMMM d")}
        </p>
      </header>

      <div className="grid md:grid-cols-[1fr_2fr] gap-12 items-center">
        
        {/* Score Ring */}
        <div className="flex flex-col items-center justify-center relative">
          <div className="relative w-48 h-48 flex items-center justify-center">
            {/* Background track */}
            <svg className="absolute inset-0 w-full h-full -rotate-90 transform" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="46" fill="transparent" stroke="currentColor" strokeWidth="2" className="text-muted/30" />
              {/* Progress arc */}
              <circle 
                cx="50" cy="50" r="46" fill="transparent" stroke="currentColor" strokeWidth="4" 
                strokeDasharray={`${(daily.score / 100) * 289} 289`}
                strokeLinecap="round"
                className={`transition-all duration-1000 ease-out ${activeRingClass.split(' ')[1]}`} 
              />
            </svg>
            <div className="text-center z-10">
              <span className={`text-6xl font-serif tracking-tighter ${activeRingClass.split(' ')[0]}`}>
                {daily.score}
              </span>
            </div>
            
            {/* Pulse effect for high scores */}
            {daily.ring === "high" && (
              <div className="absolute inset-0 rounded-full bg-primary/5 animate-ping" style={{ animationDuration: '3s' }} />
            )}
          </div>
          <div className="mt-6 text-sm text-muted-foreground tracking-widest uppercase text-center">
            Overall alignment
          </div>
        </div>

        {/* Narrative */}
        <div className="space-y-6">
          <p className="text-xl md:text-2xl leading-relaxed text-foreground font-serif bg-card/50 p-6 md:p-8 rounded-xl border border-border/50 shadow-sm relative overflow-hidden">
            <span className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-primary/50 to-transparent" />
            {daily.narrative}
          </p>
        </div>
      </div>

      {/* Suggested Actions + Contraindication */}
      <section className="grid md:grid-cols-3 gap-4 pt-8 border-t border-border/50">
        <div className="md:col-span-2 bg-card border border-border rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-medium tracking-widest uppercase text-muted-foreground">Today, lean into</h3>
          <ul className="space-y-3">
            {(daily.factors.suggestedActions ?? []).map((action: string, i: number) => (
              <li key={i} className="flex gap-3 text-foreground/90 leading-relaxed">
                <span className="text-primary font-mono text-sm pt-0.5">0{i + 1}</span>
                <span className="text-sm">{action}</span>
              </li>
            ))}
            {(daily.factors.suggestedActions ?? []).length === 0 && (
              <li className="text-sm text-muted-foreground italic">
                No specific lean today — proceed with your standard rhythm.
              </li>
            )}
          </ul>
        </div>
        <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-medium tracking-widest uppercase text-amber-500/80">Avoid</h3>
          <p className="text-sm text-foreground/90 leading-relaxed">{daily.factors.contraindication}</p>
        </div>
      </section>

      {/* Next high-signal window countdown */}
      {daily.factors.nextHighSignalWindow && (
        <section className="bg-primary/5 border border-primary/20 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-xs font-medium tracking-widest uppercase text-primary/80 mb-1">Next high-signal window</h3>
            <p className="text-foreground font-serif text-lg">{daily.factors.nextHighSignalWindow.name}</p>
            <p className="text-sm text-muted-foreground mt-1">{daily.factors.nextHighSignalWindow.description}</p>
          </div>
          <div className="flex flex-col items-start md:items-end shrink-0">
            <span className="text-3xl font-serif text-primary">
              {daily.factors.nextHighSignalWindow.daysUntil}
              <span className="text-sm text-muted-foreground ml-1 font-sans">{daily.factors.nextHighSignalWindow.daysUntil === 1 ? "day" : "days"}</span>
            </span>
            <span className="text-xs text-muted-foreground mt-1">
              {format(new Date(daily.factors.nextHighSignalWindow.date + "T00:00:00"), "EEE, MMM d")}
            </span>
          </div>
        </section>
      )}

      {/* Why? expandable component breakdown */}
      <section className="space-y-3 pt-2">
        <button
          onClick={() => setWhyOpen((s) => !s)}
          className="flex items-center gap-2 text-sm font-medium tracking-widest uppercase text-muted-foreground hover:text-primary transition-colors"
        >
          {whyOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          Why this score?
          <Tooltip>
            <TooltipTrigger asChild>
              <span><Info size={14} className="text-muted-foreground/50" /></span>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-xs">
              The seven weighted components that produced today's overall resonance score.
            </TooltipContent>
          </Tooltip>
        </button>
        {whyOpen && (
          <div className="space-y-4 bg-card border border-border rounded-xl p-5 animate-in fade-in slide-in-from-top-2 duration-300">
            {[
              { label: "Transits to Natal", value: daily.components.transits, weight: 25 },
              { label: "Numerology", value: daily.components.numerology, weight: 20 },
              { label: "Moon Sign Affinity", value: daily.components.moonSign, weight: 20 },
              { label: "Lunar Phase", value: daily.components.lunarPhase, weight: 10 },
              { label: "HD Authority Clarity", value: daily.components.hdAuthority, weight: 10 },
              { label: "Mercury / Void", value: daily.components.mercuryVoid, weight: 10 },
              { label: "Compound Bonus", value: daily.components.compoundBonus, weight: 5 },
            ].map((comp, i) => (
              <div key={i} className="flex items-center justify-between group">
                <span className="text-sm text-foreground group-hover:text-primary transition-colors">{comp.label}</span>
                <div className="flex items-center gap-3">
                  <div className="w-24 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary/70 transition-all duration-1000"
                      style={{ width: `${Math.max(0, Math.min(100, (comp.value / comp.weight) * 100))}%` }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground w-12 text-right font-mono">
                    {comp.value}/{comp.weight}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Environmental Factors */}
      <section className="space-y-6">
        <h3 className="text-sm font-medium tracking-widest uppercase text-muted-foreground">Current Environment</h3>
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-muted-foreground mb-1">Moon Sign</div>
              <div className="font-medium text-foreground">{daily.factors.moonSign} <span className="text-muted-foreground font-light text-sm">{daily.factors.moonSignDegree}°</span></div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Phase</div>
              <div className="font-medium text-foreground">{daily.factors.lunarPhase}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Personal Day</div>
              <div className="font-medium text-foreground">{daily.factors.personalDay}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground mb-1">Authority Focus</div>
              <div className="font-medium text-foreground text-sm truncate" title={daily.factors.hdAuthorityNote}>{daily.factors.hdAuthorityNote}</div>
            </div>
          </div>
          <div className="pt-4 mt-4 border-t border-border flex flex-wrap gap-2">
            {daily.factors.mercuryRetrograde && (
              <span className="px-2.5 py-1 text-xs font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20 rounded-md">Mercury Retrograde</span>
            )}
            {daily.factors.voidOfCourse && (
              <span className="px-2.5 py-1 text-xs font-medium bg-slate-500/10 text-slate-400 border border-slate-500/20 rounded-md">Void of Course Moon</span>
            )}
            {daily.factors.eclipseWindow && (
              <span className="px-2.5 py-1 text-xs font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20 rounded-md">Eclipse Window</span>
            )}
            {!daily.factors.mercuryRetrograde && !daily.factors.voidOfCourse && !daily.factors.eclipseWindow && (
              <span className="text-xs text-muted-foreground italic">No major disruptive flags today.</span>
            )}
          </div>
        </div>
      </section>

      {/* Transits & Windows */}
      <div className="grid md:grid-cols-2 gap-8">
        {daily.factors.keyTransits.length > 0 && (
          <section className="space-y-4">
            <h3 className="text-sm font-medium tracking-widest uppercase text-muted-foreground">Key Transits</h3>
            <div className="space-y-2">
              {daily.factors.keyTransits.map((t, i) => (
                <div key={i} className="p-3 bg-card border border-border rounded-lg flex items-center justify-between text-sm">
                  <span className="text-foreground">{t.transiting} <span className="text-primary px-1">{t.type}</span> Natal {t.natal}</span>
                  <span className="text-muted-foreground font-mono text-xs">{t.orb.toFixed(1)}° orb</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {daily.factors.sacredWindows.length > 0 && (
          <section className="space-y-4">
            <h3 className="text-sm font-medium tracking-widest uppercase text-muted-foreground text-primary/80">Sacred Windows Open</h3>
            <div className="space-y-3">
              {daily.factors.sacredWindows.map((w, i) => (
                <div key={i} className="p-4 bg-primary/5 border border-primary/20 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-medium text-foreground">{w.name}</h4>
                    <span className="text-xs uppercase tracking-wider text-primary">{w.intensity}</span>
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed">{w.description}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

    </div>
  );
}
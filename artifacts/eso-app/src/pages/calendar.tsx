import { useState } from "react";
import { useGetMyCalendar } from "@workspace/api-client-react";
import { format, addDays, subDays, startOfWeek, endOfWeek, parseISO } from "date-fns";
import { Loader2, ChevronLeft, ChevronRight, Moon, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export default function CalendarPage() {
  // Start with current week
  const [currentDate, setCurrentDate] = useState(new Date());
  const [isMonthView, setIsMonthView] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  // Determine range based on view
  const daysToFetch = isMonthView ? 28 : 7;
  const startDate = isMonthView ? currentDate : startOfWeek(currentDate, { weekStartsOn: 1 });
  const endDate = addDays(startDate, daysToFetch - 1);

  const startStr = format(startDate, "yyyy-MM-dd");
  const endStr = format(endDate, "yyyy-MM-dd");

  const { data: calendar, isLoading } = useGetMyCalendar({
    start: startStr,
    end: endStr
  });

  const navigate = (direction: 'prev' | 'next') => {
    const amount = isMonthView ? 28 : 7;
    setCurrentDate(direction === 'next' ? addDays(currentDate, amount) : subDays(currentDate, amount));
  };

  const dayDetails = selectedDay && calendar?.days?.find(d => d.date === selectedDay);

  const renderCell = (day: any, i: number) => {
    const isToday = day.date === format(new Date(), "yyyy-MM-dd");
    
    return (
      <div 
        key={day.date} 
        onClick={() => setSelectedDay(day.date)}
        className={`
          relative min-h-[120px] p-3 border border-border/50 bg-card/40 rounded-xl cursor-pointer
          transition-all duration-300 hover:bg-card hover:border-primary/30 group
          ${day.mercuryRetrograde ? "overflow-hidden" : ""}
          ${isToday ? "ring-1 ring-primary border-primary/50" : ""}
        `}
      >
        {/* Subtle stripes for Mercury Rx */}
        {day.mercuryRetrograde && (
          <div className="absolute inset-0 opacity-10 pointer-events-none" 
               style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 10px, currentColor 10px, currentColor 12px)', color: 'var(--color-primary)' }} 
          />
        )}
        
        {/* Header: Date + Moon */}
        <div className="flex justify-between items-start z-10 relative">
          <div className="flex flex-col">
            <span className={`text-sm font-medium ${isToday ? "text-primary" : "text-foreground"}`}>
              {format(parseISO(day.date), "EEE d")}
            </span>
            <span className="text-[10px] text-muted-foreground tracking-widest uppercase mt-0.5">{day.moonSign}</span>
          </div>
          
          <div className="flex items-center gap-1.5" title={day.lunarPhase}>
            <div className="w-4 h-4 rounded-full border border-border relative overflow-hidden bg-background">
              {/* Approximating lunar phase visually based on angle could go here, for now simple representation */}
              <div className="absolute inset-0 bg-primary/40" style={{ opacity: day.lunarPhaseAngle / 360 }} />
            </div>
          </div>
        </div>

        {/* Resonance Score Ring (Mini) */}
        <div className="absolute bottom-3 right-3 w-8 h-8 rounded-full border border-border flex items-center justify-center bg-background/50 backdrop-blur-sm z-10">
          <span className="text-[10px] font-medium text-foreground">{day.dailyScore}</span>
        </div>

        {/* Indicators */}
        <div className="absolute bottom-3 left-3 flex flex-col gap-1 z-10">
          {day.sacredWindows.length > 0 && (
            <div className="w-5 h-5 rounded bg-primary/20 text-primary flex items-center justify-center text-[10px] font-bold" title={`${day.sacredWindows.length} Sacred Windows`}>
              ★{day.sacredWindows.length}
            </div>
          )}
          {day.eclipseWindow && (
            <div className="w-5 h-5 rounded bg-purple-500/20 text-purple-400 flex items-center justify-center" title="Eclipse Window">
              <Moon size={12} />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-1000 pb-20">
      
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-serif text-foreground">The Calendar</h1>
          <p className="text-muted-foreground font-light text-sm mt-1">Energetic weather and sacred timing.</p>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center bg-card border border-border rounded-lg p-1">
            <Button 
              variant="ghost" 
              size="sm" 
              className={`h-7 px-3 text-xs ${!isMonthView ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
              onClick={() => setIsMonthView(false)}
            >
              Week
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              className={`h-7 px-3 text-xs ${isMonthView ? "bg-secondary text-foreground" : "text-muted-foreground"}`}
              onClick={() => setIsMonthView(true)}
            >
              28 Days
            </Button>
          </div>

          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => navigate('prev')}>
              <ChevronLeft size={16} />
            </Button>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => navigate('next')}>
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
        <div className={`grid gap-4 ${isMonthView ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-7" : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7"}`}>
          {calendar?.days?.map(renderCell)}
        </div>
      )}

      {/* Side Panel / Dialog for Day Details */}
      <Dialog open={!!selectedDay} onOpenChange={(open) => !open && setSelectedDay(null)}>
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
                  <span className="px-2 py-0.5 bg-secondary/50 rounded text-xs">{dayDetails.moonSign} Moon</span>
                  <span className="px-2 py-0.5 bg-secondary/50 rounded text-xs">{dayDetails.lunarPhase}</span>
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6">
                {/* Flags */}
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

                {/* Sacred Windows */}
                {dayDetails.sacredWindows.length > 0 ? (
                  <div className="space-y-4">
                    <h4 className="text-xs tracking-widest uppercase text-primary/80 font-medium">Sacred Windows</h4>
                    <div className="space-y-3">
                      {dayDetails.sacredWindows.map((w: any, i: number) => (
                        <div key={i} className="p-3 bg-primary/5 border border-primary/10 rounded-lg">
                          <div className="flex justify-between items-center mb-1">
                            <span className="font-medium text-sm text-foreground">{w.name}</span>
                            <span className="text-[10px] uppercase text-primary border border-primary/20 px-1.5 rounded">{w.intensity}</span>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">{w.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground italic py-4">
                    No major sacred windows open on this day.
                  </div>
                )}

                <div className="pt-4 border-t border-border/50 text-center">
                  <Button variant="ghost" className="text-primary hover:text-primary/80 hover:bg-primary/10 w-full" onClick={() => {
                    // In a real app we'd navigate to /today with ?date=xyz
                    // but the spec just says "Open in Today link"
                    window.location.href = `/today?date=${dayDetails.date}`;
                  }}>
                    View Full Resonance Reading
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

    </div>
  );
}
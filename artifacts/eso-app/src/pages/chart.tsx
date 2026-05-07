import { useGetMyInsights } from "@workspace/api-client-react";
import { Loader2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  buildPlacementReading,
  buildAscendantReading,
  signFromLongitude,
} from "./chartReadings";

export default function Chart() {
  const { data: insights, isLoading } = useGetMyInsights();

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="text-sm font-medium tracking-widest uppercase text-muted-foreground">LOADING INSIGHTS</p>
        </div>
      </div>
    );
  }

  if (!insights) {
    return <div className="text-center text-muted-foreground mt-20">Unable to load insights.</div>;
  }

  // Simplified SVG Natal Chart visualization
  const renderWheel = () => {
    const { astrology } = insights;
    const cx = 200;
    const cy = 200;
    const rOuter = 180;
    const rInner = 80;

    return (
      <div className="relative aspect-square w-full max-w-md mx-auto bg-card border border-border/50 rounded-full shadow-lg p-4 flex items-center justify-center overflow-hidden group">
        <svg viewBox="0 0 400 400" className="w-full h-full transform -rotate-90">
          {/* Base Rings */}
          <circle cx={cx} cy={cy} r={rOuter} fill="transparent" stroke="currentColor" strokeWidth="1" className="text-border" />
          <circle cx={cx} cy={cy} r={rInner} fill="transparent" stroke="currentColor" strokeWidth="1" className="text-border" />
          
          {/* Ascendant Line (if time known) */}
          {astrology.hasTime && astrology.ascendant !== null && (
            <line 
              x1={cx - rOuter} y1={cy} 
              x2={cx + rOuter} y2={cy} 
              stroke="currentColor" strokeWidth="2" className="text-primary/50" 
              transform={`rotate(${astrology.ascendant}, ${cx}, ${cy})`}
            />
          )}

          {/* Planets */}
          {astrology.bodies.map((body, i) => {
            const angle = body.longitude;
            const rad = (angle * Math.PI) / 180;
            const planetR = rInner + (rOuter - rInner) / 2; // middle of the track
            const x = cx + planetR * Math.cos(rad);
            const y = cy + planetR * Math.sin(rad);

            return (
              <g key={i}>
                <circle cx={x} cy={y} r={4} fill="currentColor" className="text-primary" />
                <text 
                  x={x + 8} y={y} 
                  fill="currentColor" 
                  fontSize="10" 
                  className="text-muted-foreground font-mono transform rotate-90"
                  transform={`rotate(90, ${x + 8}, ${y})`}
                >
                  {body.body.substring(0, 2)}
                </text>
              </g>
            );
          })}
        </svg>
        
        {/* Label */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-center bg-background/80 backdrop-blur-sm p-4 rounded-full border border-border/50">
            <div className="text-sm font-serif text-foreground">Natal Chart</div>
            {!astrology.hasTime && (
              <div className="text-xs text-muted-foreground tracking-widest uppercase scale-75 mt-1">House-Free</div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-16 animate-in fade-in slide-in-from-bottom-4 duration-1000 pb-20">
      
      {/* Chart Section */}
      <section className="space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-serif text-foreground">The Blueprint</h1>
          <p className="text-muted-foreground font-light">Your energetic architecture.</p>
        </div>
        {renderWheel()}
      </section>

      {/* Placements — Costar-style written readings for each body */}
      <section className="space-y-6" data-testid="chart-placements">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-serif text-foreground">Placements</h2>
            <p className="text-sm text-muted-foreground font-light">
              What each body in your chart is doing, in plain language.
            </p>
          </div>
        </div>

        {!insights.astrology.hasTime && (
          <p
            className="text-xs text-muted-foreground bg-muted/30 border border-border/50 rounded-md px-3 py-2"
            data-testid="placements-no-time-note"
          >
            We don't know your birth time, so we can show the <em>sign</em>{" "}
            reading for each placement but not the <em>house</em> it falls in.
            Add a birth time in Settings to unlock house readings.
          </p>
        )}

        <div className="space-y-4">
          {insights.astrology.hasTime &&
            insights.astrology.ascendant !== null &&
            (() => {
              const ascSign = signFromLongitude(insights.astrology.ascendant);
              const reading = buildAscendantReading(ascSign);
              if (!reading) return null;
              return (
                <article
                  key="ascendant"
                  data-testid="placement-ascendant"
                  className="bg-card border border-border rounded-xl p-6 space-y-3"
                >
                  <h3 className="text-xl font-serif text-foreground">
                    {reading.title}
                  </h3>
                  <p className="text-sm text-muted-foreground font-light leading-relaxed">
                    {reading.intro}
                  </p>
                  <p className="text-sm text-foreground font-light leading-relaxed">
                    {reading.signSentence}
                  </p>
                  <p className="text-sm text-foreground font-light leading-relaxed italic">
                    {reading.guidanceSentence}
                  </p>
                </article>
              );
            })()}

          {insights.astrology.bodies.map((b) => {
            const reading = buildPlacementReading(b.body, b.sign, b.house ?? null);
            if (!reading) return null;
            return (
              <article
                key={b.body}
                data-testid={`placement-${b.body.toLowerCase()}`}
                className="bg-card border border-border rounded-xl p-6 space-y-3"
              >
                <h3 className="text-xl font-serif text-foreground">
                  {reading.title}
                  {b.retrograde && (
                    <span
                      className="ml-2 text-xs font-sans uppercase tracking-widest text-muted-foreground align-middle"
                      title="Retrograde"
                    >
                      ℞
                    </span>
                  )}
                </h3>
                <p className="text-sm text-muted-foreground font-light leading-relaxed">
                  {reading.intro}
                </p>
                <p className="text-sm text-foreground font-light leading-relaxed">
                  {reading.signSentence}
                </p>
                {reading.houseSentence && (
                  <p className="text-sm text-foreground font-light leading-relaxed">
                    {reading.houseSentence}
                  </p>
                )}
                <p className="text-sm text-foreground font-light leading-relaxed italic">
                  {reading.guidanceSentence}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Breakdown Panels */}
      <div className="grid md:grid-cols-2 gap-6">
        
        {/* Human Design */}
        <div className="bg-card border border-border rounded-xl p-6 space-y-6">
          <h2 className="font-serif text-xl text-foreground flex items-center gap-3">
            <div className="w-6 h-px bg-primary/50" /> Human Design
          </h2>
          <div className="space-y-4">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Type & Profile</div>
              <div className="text-lg text-foreground font-medium">{insights.humanDesign.type} <span className="text-muted-foreground font-normal text-sm ml-2">{insights.humanDesign.profile}</span></div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Authority & Strategy</div>
              <div className="text-sm text-foreground">{insights.humanDesign.authority} • {insights.humanDesign.strategy}</div>
            </div>
            {insights.humanDesign.definedCenters.length > 0 && (
              <div>
                <div className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Defined Centers</div>
                <div className="flex flex-wrap gap-2">
                  {insights.humanDesign.definedCenters.map(c => (
                    <span key={c} className="px-2.5 py-1 bg-primary/10 text-primary border border-primary/20 text-xs rounded-md">{c}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Numerology */}
        <div className="bg-card border border-border rounded-xl p-6 space-y-6">
          <h2 className="font-serif text-xl text-foreground flex items-center gap-3">
            <div className="w-6 h-px bg-primary/50" /> Chaldean Numerology
          </h2>
          <div className="grid grid-cols-2 gap-y-6 gap-x-4">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Life Path</div>
              <div className="text-2xl font-serif text-foreground">{insights.numerology.lifePathReduced} <span className="text-sm text-muted-foreground font-sans">({insights.numerology.lifePath})</span></div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Expression</div>
              <div className="text-2xl font-serif text-foreground">{insights.numerology.expressionReduced} <span className="text-sm text-muted-foreground font-sans">({insights.numerology.expression})</span></div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Soul Urge</div>
              <div className="text-2xl font-serif text-foreground">{insights.numerology.soulUrgeReduced}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Personality</div>
              <div className="text-2xl font-serif text-foreground">{insights.numerology.personalityReduced}</div>
            </div>
          </div>
        </div>

        {/* Vedic Antahkarana */}
        <div className="bg-card border border-border rounded-xl p-6 space-y-6">
          <h2 className="font-serif text-xl text-foreground flex items-center gap-3">
            <div className="w-6 h-px bg-primary/50" /> Vedic Mind (Antahkarana)
          </h2>
          <div className="space-y-4">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Birth Lunar Phase</div>
              <div className="text-sm text-foreground">{insights.vedic.tithiName} ({insights.vedic.paksha} Paksha)</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Nakshatra</div>
              <div className="text-sm text-foreground">{insights.vedic.nakshatra} (Pada {insights.vedic.nakshatraPada})</div>
            </div>
            
            <div className="pt-2">
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-3">Mental Distribution</div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between items-center"><span className="text-muted-foreground w-20">Manas</span> <div className="flex-1 mx-3 h-1 bg-muted rounded overflow-hidden"><div className="h-full bg-primary/70" style={{width: `${insights.vedic.antahkarana.manas * 100}%`}}/></div> <span className="font-mono text-xs">{Math.round(insights.vedic.antahkarana.manas * 100)}%</span></div>
                <div className="flex justify-between items-center"><span className="text-muted-foreground w-20">Buddhi</span> <div className="flex-1 mx-3 h-1 bg-muted rounded overflow-hidden"><div className="h-full bg-primary/70" style={{width: `${insights.vedic.antahkarana.buddhi * 100}%`}}/></div> <span className="font-mono text-xs">{Math.round(insights.vedic.antahkarana.buddhi * 100)}%</span></div>
                <div className="flex justify-between items-center"><span className="text-muted-foreground w-20">Ahamkara</span> <div className="flex-1 mx-3 h-1 bg-muted rounded overflow-hidden"><div className="h-full bg-primary/70" style={{width: `${insights.vedic.antahkarana.ahamkara * 100}%`}}/></div> <span className="font-mono text-xs">{Math.round(insights.vedic.antahkarana.ahamkara * 100)}%</span></div>
                <div className="flex justify-between items-center"><span className="text-muted-foreground w-20">Chitta</span> <div className="flex-1 mx-3 h-1 bg-muted rounded overflow-hidden"><div className="h-full bg-primary/70" style={{width: `${insights.vedic.antahkarana.chitta * 100}%`}}/></div> <span className="font-mono text-xs">{Math.round(insights.vedic.antahkarana.chitta * 100)}%</span></div>
              </div>
            </div>
          </div>
        </div>

        {/* Jungian Shadow */}
        <div className="bg-card border border-border rounded-xl p-6 space-y-6">
          <h2 className="font-serif text-xl text-foreground flex items-center gap-3">
            <div className="w-6 h-px bg-primary/50" /> Jungian Synthesis
          </h2>
          <div className="space-y-5">
            <div>
              <div className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Shadow Seeds</div>
              <div className="space-y-3">
                {insights.jungian.shadowSeeds.slice(0, 2).map((seed, i) => (
                  <div key={i} className="text-sm">
                    <span className="text-primary font-medium mr-2">{seed.theme}.</span>
                    <span className="text-muted-foreground">{seed.prompt}</span>
                  </div>
                ))}
              </div>
            </div>
            {insights.jungian.integrationLines.length > 0 && (
              <div className="pt-2 border-t border-border/50">
                <div className="text-xs text-muted-foreground uppercase tracking-widest mt-3 mb-2">Integration Focus</div>
                <p className="text-sm text-foreground italic">"{insights.jungian.integrationLines[0]}"</p>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
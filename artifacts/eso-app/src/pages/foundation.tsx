import {
  useGetMyFoundation,
  useRegenerateMyFoundation,
  getGetMyFoundationQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

export default function Foundation() {
  const queryClient = useQueryClient();
  const { data: foundationEnv, isLoading, isError, error } = useGetMyFoundation({
    query: {
      queryKey: getGetMyFoundationQueryKey(),
      refetchInterval: (query) =>
        query.state.data?.status === "generating" ? 4000 : false,
    },
  });

  // The POST returns the freshly-persisted envelope (status: "generating").
  // Seed the GET cache with it so the page immediately switches to the
  // "Synthesizing" view AND the refetchInterval polling kicks in. Without
  // this, the cached "error" state stays put and Try Again silently appears
  // to do nothing even though the server is regenerating in the background.
  const regenerate = useRegenerateMyFoundation({
    mutation: {
      onSuccess: (data) => {
        queryClient.setQueryData(getGetMyFoundationQueryKey(), data);
      },
    },
  });

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-primary">
          <Loader2 className="w-8 h-8 animate-spin" />
          <p className="text-sm font-medium tracking-widest uppercase text-muted-foreground">LOADING</p>
        </div>
      </div>
    );
  }

  if (isError || foundationEnv?.status === "error") {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] space-y-6 max-w-md mx-auto text-center">
        <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center text-destructive">
          <AlertCircle size={32} />
        </div>
        <h2 className="text-2xl font-serif text-foreground">Synthesis Interrupted</h2>
        <p className="text-muted-foreground font-light">
          {error?.message || foundationEnv?.error || "An error occurred while generating your foundation reading."}
        </p>
        <Button 
          onClick={() => regenerate.mutate()} 
          disabled={regenerate.isPending}
          className="bg-primary text-primary-foreground hover:bg-primary/90 mt-4"
        >
          {regenerate.isPending ? <Loader2 className="animate-spin mr-2" size={16} /> : null}
          Try Again
        </Button>
      </div>
    );
  }

  if (foundationEnv?.status === "missing") {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] space-y-8 max-w-lg mx-auto text-center animate-in fade-in duration-1000">
        <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center text-primary/50">
          <div className="w-8 h-8 border border-primary/30 rounded-full" />
        </div>
        <div className="space-y-4">
          <h2 className="text-3xl font-serif text-foreground">The Blank Canvas</h2>
          <p className="text-muted-foreground font-light leading-relaxed">
            Your profile details are set, but the synthesis has not yet been woven. We use advanced language models to interpret your distinct energetic combination into a single cohesive narrative.
          </p>
        </div>
        <Button 
          size="lg"
          onClick={() => regenerate.mutate()} 
          disabled={regenerate.isPending}
          className="bg-primary text-primary-foreground hover:bg-primary/90 px-8 h-12"
        >
          {regenerate.isPending ? <Loader2 className="animate-spin mr-2" size={18} /> : "Generate Reading"}
        </Button>
      </div>
    );
  }

  if (foundationEnv?.status === "generating") {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] space-y-8 max-w-md mx-auto text-center animate-in fade-in duration-1000">
        <div className="w-24 h-24 relative flex items-center justify-center">
          <div className="absolute inset-0 border-2 border-primary/20 border-t-primary rounded-full animate-spin" style={{ animationDuration: '3s' }} />
          <div className="w-16 h-16 border border-primary/40 rounded-full flex items-center justify-center animate-pulse">
            <div className="w-8 h-8 border border-primary/60 rounded-full" />
          </div>
        </div>
        <div className="space-y-3">
          <h2 className="text-2xl font-serif text-foreground">Synthesizing</h2>
          <p className="text-muted-foreground font-light">
            Weaving the disparate threads of your chart into a unified narrative. This requires a moment of deep reflection.
          </p>
        </div>
      </div>
    );
  }

  if (!foundationEnv?.sections) return null;

  const sections = [
    { id: "bigThree", title: "The Big Three", content: foundationEnv.sections.bigThree },
    { id: "numerologicalCore", title: "Numerological Core", content: foundationEnv.sections.numerologicalCore },
    { id: "humanDesignOS", title: "Human Design Operating System", content: foundationEnv.sections.humanDesignOS },
    { id: "innerInstrument", title: "The Inner Instrument", content: foundationEnv.sections.innerInstrument },
    { id: "shadowProfile", title: "Shadow Profile", content: foundationEnv.sections.shadowProfile },
    { id: "convergenceMap", title: "Convergence Map", content: foundationEnv.sections.convergenceMap },
    { id: "fourPillarsStrategy", title: "Four Pillars Strategy", content: foundationEnv.sections.fourPillarsStrategy },
    { id: "forwardCalendar", title: "Forward Calendar — Next 90 Days", content: foundationEnv.sections.forwardCalendar },
    { id: "practiceSet", title: "Practice Set", content: foundationEnv.sections.practiceSet },
  ];

  return (
    <div className="flex flex-col md:flex-row gap-12 animate-in fade-in duration-1000 pb-20 relative items-start">
      
      {/* TOC (Sticky on desktop) */}
      <div className="hidden lg:block w-64 shrink-0 sticky top-12 pt-8">
        <div className="text-xs font-medium tracking-widest uppercase text-muted-foreground mb-6">Contents</div>
        <ul className="space-y-4 text-sm font-light">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="text-muted-foreground hover:text-primary transition-colors block">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </div>

      {/* Main Content */}
      <div className="flex-1 max-w-2xl mx-auto lg:mx-0 w-full space-y-24 pt-8">
        
        <header className="space-y-6 pb-8 border-b border-border/50">
          <h1 className="text-4xl md:text-5xl font-serif text-foreground leading-tight">Foundation Reading</h1>
          <p className="text-xl text-muted-foreground font-light leading-relaxed">
            A synthesized portrait braided from Western astrology, Chaldean numerology, Human Design, the Vedic Antahkarana, and Jungian shadow work.
          </p>
          {foundationEnv.lastQuarterRef && (
            <p className="text-xs text-muted-foreground/70 font-light tracking-wide">
              Forward Calendar &amp; Practice Set last refreshed for {foundationEnv.lastQuarterRef}
            </p>
          )}
        </header>

        <div className="space-y-24">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="scroll-mt-24">
              <h2 className="text-2xl font-serif text-foreground mb-8 flex items-center gap-4">
                <span className="w-8 h-px bg-primary/50" />
                {section.title}
              </h2>
              <div className="prose prose-invert max-w-none space-y-5 text-muted-foreground font-light text-[1.05rem] leading-relaxed">
                {section.content
                  .split(/\n{2,}/)
                  .map((p) => p.trim())
                  .filter((p) => p.length > 0)
                  .map((paragraph, idx) => (
                    <p key={idx} className="whitespace-pre-line">
                      {paragraph}
                    </p>
                  ))}
              </div>
            </section>
          ))}
        </div>

        <footer className="pt-16 pb-8 border-t border-border/50 mt-24 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-muted-foreground">
          <div className="flex items-center gap-4">
            <span>{foundationEnv.wordCount} words</span>
            {foundationEnv.model && <span>•</span>}
            {foundationEnv.model && <span>{foundationEnv.model}</span>}
          </div>
          
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => regenerate.mutate()}
            disabled={regenerate.isPending}
            className="text-muted-foreground hover:text-primary hover:bg-primary/10 gap-2"
          >
            {regenerate.isPending ? <Loader2 className="animate-spin" size={14} /> : <RefreshCw size={14} />}
            Regenerate Reading
          </Button>
        </footer>
      </div>

    </div>
  );
}
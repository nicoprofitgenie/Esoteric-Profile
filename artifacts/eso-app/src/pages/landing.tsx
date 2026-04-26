import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function Landing() {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground overflow-hidden selection:bg-primary/30 selection:text-primary">
      {/* Navigation */}
      <nav className="fixed top-0 w-full z-50 px-6 py-6 flex justify-between items-center backdrop-blur-md bg-background/80 border-b border-border/50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-primary font-serif italic font-bold">
            E
          </div>
          <span className="font-serif text-2xl tracking-wide text-foreground">Eso</span>
        </div>
        <div className="flex gap-4">
          <Link href="/sign-in">
            <Button variant="ghost" className="text-muted-foreground hover:text-foreground">Sign in</Button>
          </Link>
          <Link href="/sign-up">
            <Button className="bg-primary text-primary-foreground hover:bg-primary/90">Begin</Button>
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative min-h-[90vh] flex flex-col items-center justify-center px-4 text-center">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-[30rem] h-[30rem] bg-secondary/20 rounded-full blur-[100px]" />
        </div>
        
        <div className="z-10 max-w-3xl mx-auto flex flex-col items-center space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-1000">
          <h1 className="text-5xl md:text-7xl font-serif text-foreground leading-[1.1] tracking-tight">
            A precise mirror <br /> for the inner life.
          </h1>
          <p className="text-xl md:text-2xl text-muted-foreground font-light max-w-2xl leading-relaxed">
            Astrology, numerology, Human Design, and Jungian psychology synthesized into a single, coherent portrait. For those who take self-knowledge seriously.
          </p>
          <div className="pt-8">
            <Link href="/sign-up">
              <Button size="lg" className="h-14 px-10 text-lg bg-primary text-primary-foreground hover:bg-primary/90 font-medium tracking-wide">
                Start your reading
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Feature Section */}
      <section className="py-32 px-6 bg-card/50 border-t border-border">
        <div className="max-w-5xl mx-auto space-y-24">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <div className="space-y-6">
              <h2 className="text-3xl font-serif text-foreground">Five systems. One narrative.</h2>
              <p className="text-muted-foreground leading-relaxed text-lg font-light">
                We draw from Western whole-sign astrology, Chaldean numerology, Human Design, Vedic Antahkarana, and Jungian shadow mapping. Not as separate parlor tricks, but woven into a continuous, literary exploration of your nature.
              </p>
            </div>
            <div className="aspect-square bg-background border border-border rounded-xl flex items-center justify-center relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-tr from-primary/10 to-transparent opacity-50 group-hover:opacity-100 transition-opacity duration-700" />
              <div className="w-48 h-48 border border-primary/20 rounded-full flex items-center justify-center">
                <div className="w-32 h-32 border border-primary/40 rounded-full flex items-center justify-center">
                  <div className="w-16 h-16 border border-primary/60 rounded-full" />
                </div>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-16 items-center flex-col-reverse md:flex-row-reverse">
            <div className="aspect-square bg-background border border-border rounded-xl flex items-center justify-center p-12">
              <div className="space-y-4 w-full">
                <div className="h-2 w-1/3 bg-primary/20 rounded" />
                <div className="h-2 w-full bg-muted rounded" />
                <div className="h-2 w-5/6 bg-muted rounded" />
                <div className="h-2 w-4/6 bg-muted rounded" />
                <div className="pt-4 h-2 w-1/4 bg-primary/20 rounded" />
                <div className="h-2 w-11/12 bg-muted rounded" />
                <div className="h-2 w-full bg-muted rounded" />
              </div>
            </div>
            <div className="space-y-6">
              <h2 className="text-3xl font-serif text-foreground">Daily resonance, calculated precisely.</h2>
              <p className="text-muted-foreground leading-relaxed text-lg font-light">
                Every day brings a different energetic weather. We analyze current planetary transits, lunar phases, and numerological cycles against your natal chart to give you a single resonance score and a brief, grounding orientation for the hours ahead.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer CTA */}
      <section className="py-32 px-4 text-center">
        <div className="max-w-2xl mx-auto space-y-8">
          <h2 className="text-4xl font-serif text-foreground">Begin the synthesis.</h2>
          <p className="text-muted-foreground text-lg font-light">
            Enter your birth details and allow us to generate your foundation reading.
          </p>
          <div className="pt-8">
            <Link href="/sign-up">
              <Button size="lg" className="h-14 px-10 text-lg bg-primary text-primary-foreground hover:bg-primary/90 font-medium tracking-wide">
                Create an account
              </Button>
            </Link>
          </div>
        </div>
      </section>
      
      <footer className="py-8 text-center text-sm text-muted-foreground border-t border-border">
        <p>© {new Date().getFullYear()} Eso. All rights reserved.</p>
      </footer>
    </div>
  );
}
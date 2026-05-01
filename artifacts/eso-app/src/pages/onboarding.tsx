import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Loader2,
  ArrowRight,
  ArrowLeft,
  Check,
  Search,
  MapPin,
  Sparkles,
  Layers,
  MoonStar,
} from "lucide-react";
import {
  useUpsertMyProfile,
  useRegenerateMyFoundation,
  useSearchLocations,
  getSearchLocationsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

const onboardingSchema = z
  .object({
    dailyName: z.string().min(1, "Please enter your name."),
    birthDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Please enter a valid date (YYYY-MM-DD)."),
    birthHasTime: z.boolean(),
    birthTime: z.string().optional().nullable(),
    birthLocationName: z.string().min(1, "Please select a birth location."),
    // Don't reject 0 — the equator (lat=0) and prime meridian (lon=0) are
    // legitimate. "Did the user actually pick from autocomplete" is enforced
    // by birthLocationName + birthTimezone being non-empty (both are only set
    // by the autocomplete handler).
    birthLat: z.number().min(-90).max(90),
    birthLon: z.number().min(-180).max(180),
    birthTimezone: z.string().min(1, "Please select a birth location."),
    // Defaulted to true so users who tap Continue without explicitly
    // toggling get the conservative protocol surface (which they can
    // always disable later from the in-Calendar prompt).
    vitalityGuidanceEnabled: z.boolean().default(true),
  })
  .superRefine((val, ctx) => {
    if (val.birthHasTime) {
      const t = (val.birthTime ?? "").trim();
      if (!/^\d{2}:\d{2}$/.test(t)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["birthTime"],
          message:
            "Please enter your birth time, or tap \"I don't know my birth time\".",
        });
      }
    }
  });

type OnboardingFormValues = z.infer<typeof onboardingSchema>;

// 6 input steps: welcome + date + time + location + name + energy-practice.
// The numeric step indices for downstream branches shift accordingly so the
// reveal screen stays the second-to-last step and "generating" is last.
const TOTAL_INPUT_STEPS = 6;
const ENERGY_PRACTICE_STEP = 6;
const REVEAL_STEP = 7;
const GENERATING_STEP = 8;

export default function Onboarding() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const upsertProfile = useUpsertMyProfile();
  const regenerateFoundation = useRegenerateMyFoundation();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const { data: locationsData, isLoading: isLoadingLocations } =
    useSearchLocations(
      { q: debouncedSearch },
      {
        query: {
          enabled: debouncedSearch.length >= 2,
          queryKey: getSearchLocationsQueryKey({ q: debouncedSearch }),
        },
      },
    );

  const form = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      dailyName: "",
      birthDate: "",
      birthHasTime: true,
      birthTime: "",
      birthLocationName: "",
      birthLat: 0,
      birthLon: 0,
      birthTimezone: "",
      vitalityGuidanceEnabled: true,
    },
  });

  const { watch, setValue } = form;
  const birthHasTime = watch("birthHasTime");

  const nextStep = async (
    fieldsToValidate: (keyof OnboardingFormValues)[] = [],
  ) => {
    if (fieldsToValidate.length === 0) {
      setStep((s) => s + 1);
      return;
    }
    const isValid = await form.trigger(fieldsToValidate);
    if (isValid) setStep((s) => s + 1);
  };

  const prevStep = () => setStep((s) => Math.max(1, s - 1));

  const onSubmit = async (data: OnboardingFormValues) => {
    setStep(GENERATING_STEP);
    try {
      await upsertProfile.mutateAsync({ data });
      await regenerateFoundation.mutateAsync();

      queryClient.invalidateQueries({ queryKey: ["/api/me/profile"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me/foundation"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me/insights"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me/daily"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me/calendar"] });

      setLocation("/foundation");
    } catch (error) {
      console.error("Failed to save profile", error);
      setStep(REVEAL_STEP);
    }
  };

  const inputStepIndex = Math.min(step, TOTAL_INPUT_STEPS);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground selection:bg-primary/30 selection:text-primary">
      <div className="flex-1 flex flex-col items-center justify-center p-6 max-w-2xl mx-auto w-full">
        {step <= TOTAL_INPUT_STEPS && (
          <div className="w-full flex gap-2 mb-12">
            {Array.from({ length: TOTAL_INPUT_STEPS }, (_, i) => i + 1).map(
              (i) => (
                <div
                  key={i}
                  className={`h-1 flex-1 rounded-full transition-colors duration-500 ${
                    i <= inputStepIndex ? "bg-primary" : "bg-muted"
                  }`}
                />
              ),
            )}
          </div>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="w-full">
            {/* Step 1: Welcome */}
            {step === 1 && (
              <div className="space-y-10 text-center animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="w-20 h-20 mx-auto rounded-full border border-primary/30 flex items-center justify-center bg-primary/5">
                  <Sparkles className="text-primary" size={28} />
                </div>
                <div className="space-y-4">
                  <h1 className="text-4xl md:text-5xl font-serif">
                    Welcome to your inner cosmology.
                  </h1>
                  <p className="text-muted-foreground font-light max-w-lg mx-auto leading-relaxed">
                    In a moment we'll ask for your birth date, time, place, and
                    daily name. From those four answers we will weave together
                    five lineages — Western astrology, Chaldean numerology,
                    Human Design, Vedic instrument, and Jungian shadow — and
                    return one continuous reading written in a single voice.
                  </p>
                </div>
                <Button
                  type="button"
                  size="lg"
                  onClick={() => nextStep()}
                  className="gap-2"
                >
                  Begin <ArrowRight size={16} />
                </Button>
              </div>
            )}

            {/* Step 2: Date */}
            {step === 2 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">When were you born?</h2>
                  <p className="text-muted-foreground font-light">
                    Your exact date of entry into the world.
                  </p>
                </div>
                <FormField
                  control={form.control}
                  name="birthDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Date (YYYY-MM-DD)</FormLabel>
                      <FormControl>
                        <Input
                          type="date"
                          className="text-xl h-14 bg-card border-border focus-visible:ring-primary"
                          {...field}
                          autoFocus
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex justify-between pt-8">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={prevStep}
                    className="gap-2 text-muted-foreground"
                  >
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button
                    type="button"
                    onClick={() => nextStep(["birthDate"])}
                    className="gap-2"
                  >
                    Continue <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3: Time + fallback */}
            {step === 3 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">
                    What time were you born?
                  </h2>
                  <p className="text-muted-foreground font-light">
                    Time unlocks rising sign, houses, and Human Design centers.
                    If you don't know it, the reading still works — sections
                    relying on time will say so.
                  </p>
                </div>

                <FormField
                  control={form.control}
                  name="birthHasTime"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border border-border bg-card p-4">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base font-medium">
                          I know my birth time
                        </FormLabel>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                {birthHasTime ? (
                  <FormField
                    control={form.control}
                    name="birthTime"
                    render={({ field }) => (
                      <FormItem className="animate-in fade-in duration-300">
                        <FormLabel>Time (Local to birth place)</FormLabel>
                        <FormControl>
                          <Input
                            type="time"
                            className="text-xl h-14 bg-card border-border focus-visible:ring-primary"
                            {...field}
                            value={field.value || ""}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : (
                  <div className="rounded-lg border border-border/60 bg-muted/30 p-4 text-sm text-muted-foreground leading-relaxed">
                    No problem. We'll compute your chart at noon local time and
                    flag any reading that depends on a precise time.
                  </div>
                )}

                <div className="flex justify-between pt-8">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={prevStep}
                    className="gap-2 text-muted-foreground"
                  >
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button
                    type="button"
                    onClick={() =>
                      nextStep([
                        "birthHasTime",
                        ...(birthHasTime ? (["birthTime"] as const) : []),
                      ])
                    }
                    className="gap-2"
                  >
                    Continue <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 4: Location autocomplete + timezone */}
            {step === 4 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">Where were you born?</h2>
                  <p className="text-muted-foreground font-light">
                    Your city sets latitude, longitude, and the local timezone
                    we use to compute every placement.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="relative">
                    <Search
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                      size={18}
                    />
                    <Input
                      placeholder="Search city, state, country..."
                      className="pl-10 h-14 text-lg bg-card border-border"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      autoFocus
                    />
                    {isLoadingLocations && (
                      <Loader2
                        className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted-foreground"
                        size={18}
                      />
                    )}
                  </div>

                  {debouncedSearch.length >= 2 && locationsData?.results && (
                    <div className="border border-border rounded-lg bg-card overflow-hidden divide-y divide-border max-h-64 overflow-y-auto">
                      {locationsData.results.length === 0 ? (
                        <div className="p-4 text-center text-muted-foreground text-sm">
                          No locations found.
                        </div>
                      ) : (
                        locationsData.results.map((loc, i) => (
                          <button
                            key={i}
                            type="button"
                            className="w-full text-left px-4 py-3 hover:bg-secondary/50 transition-colors flex items-start gap-3"
                            onClick={() => {
                              setValue(
                                "birthLocationName",
                                `${loc.name}, ${loc.country}`,
                              );
                              setValue("birthLat", loc.lat);
                              setValue("birthLon", loc.lon);
                              setValue("birthTimezone", loc.timezone);
                              setSearchQuery(`${loc.name}, ${loc.country}`);
                            }}
                          >
                            <MapPin
                              className="text-primary mt-0.5 shrink-0"
                              size={16}
                            />
                            <div>
                              <div className="font-medium text-foreground">
                                {loc.name}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {loc.country} • {loc.timezone}
                              </div>
                            </div>
                            {watch("birthLocationName") ===
                              `${loc.name}, ${loc.country}` && (
                              <Check
                                className="ml-auto text-primary"
                                size={18}
                              />
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {watch("birthTimezone") && (
                    <div className="text-xs text-muted-foreground">
                      Timezone:{" "}
                      <span className="text-foreground font-mono">
                        {watch("birthTimezone")}
                      </span>
                    </div>
                  )}

                  <FormField
                    control={form.control}
                    name="birthLocationName"
                    render={() => (
                      <FormItem>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="flex justify-between pt-8">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={prevStep}
                    className="gap-2 text-muted-foreground"
                  >
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button
                    type="button"
                    onClick={() =>
                      nextStep([
                        "birthLocationName",
                        "birthLat",
                        "birthLon",
                        "birthTimezone",
                      ])
                    }
                    className="gap-2"
                    disabled={!watch("birthLocationName")}
                  >
                    Continue <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 5: Daily name */}
            {step === 5 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">
                    What name do you use day-to-day?
                  </h2>
                  <p className="text-muted-foreground font-light">
                    Chaldean numerology reads the name you actually answer to —
                    not necessarily the one on your birth certificate.
                  </p>
                </div>
                <FormField
                  control={form.control}
                  name="dailyName"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <Input
                          placeholder="e.g. Eleanor"
                          className="text-2xl h-14 bg-transparent border-t-0 border-x-0 border-b-2 border-muted focus-visible:border-primary rounded-none px-0 focus-visible:ring-0 shadow-none font-serif"
                          {...field}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              nextStep(["dailyName"]);
                            }
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex justify-between pt-8">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={prevStep}
                    className="gap-2 text-muted-foreground"
                  >
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button
                    type="button"
                    onClick={() => nextStep(["dailyName"])}
                    className="gap-2"
                  >
                    Continue <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 6: Energy practice — vitality / lunar conservation opt-in */}
            {step === ENERGY_PRACTICE_STEP && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="text-center space-y-4">
                  <div className="w-16 h-16 mx-auto rounded-full border border-primary/30 flex items-center justify-center bg-primary/5">
                    <MoonStar className="text-primary" size={24} />
                  </div>
                  <h2 className="text-3xl font-serif">Energy practice</h2>
                </div>
                <div className="space-y-4 text-muted-foreground font-light leading-relaxed">
                  <p>
                    Across Taoist and Tantric lineages, the lunar cycle is read
                    as a tide of vitality. The waxing half of the month
                    (First Quarter through Full Moon) is when the body is
                    invited to <em>gather and store</em>; the waning half (Full
                    Moon through New) is when it can <em>spend and release</em>{" "}
                    without depletion.
                  </p>
                  <p>
                    If you turn this on, your Calendar will mark each day as{" "}
                    <span className="text-foreground">Conserve</span>,{" "}
                    <span className="text-foreground">Release</span>, or{" "}
                    <span className="text-foreground">Neutral</span>, with
                    Full-Moon days flagged as the peak conservation window. No
                    other behaviour changes — your Resonance score and sacred
                    windows stay exactly the same.
                  </p>
                </div>
                <FormField
                  control={form.control}
                  name="vitalityGuidanceEnabled"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border border-border bg-card p-4">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base font-medium">
                          Show vitality guidance on my calendar?
                        </FormLabel>
                        <p className="text-xs text-muted-foreground font-light">
                          You can change this later from the Calendar.
                        </p>
                      </div>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          aria-label="Show vitality guidance on my calendar?"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <div className="flex justify-between pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={prevStep}
                    className="gap-2 text-muted-foreground"
                  >
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button
                    type="button"
                    onClick={() => nextStep()}
                    className="gap-2"
                  >
                    Continue <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 7: Three layers teaching → Big Three reveal */}
            {step === REVEAL_STEP && (
              <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="text-center space-y-4">
                  <div className="w-16 h-16 mx-auto rounded-full border border-primary/30 flex items-center justify-center bg-primary/5">
                    <Layers className="text-primary" size={24} />
                  </div>
                  <h2 className="text-3xl font-serif">
                    Before we reveal your Big Three.
                  </h2>
                  <p className="text-muted-foreground font-light max-w-xl mx-auto leading-relaxed">
                    Western astrology calls these the three load-bearing
                    placements of a chart. They are usually the first thing
                    anyone learns about themselves — and the most often
                    flattened. Read them in order before you scroll on.
                  </p>
                </div>

                <ol className="space-y-5">
                  <li className="flex gap-4 p-5 bg-card border border-border rounded-xl">
                    <span className="font-mono text-primary text-sm pt-0.5">
                      01
                    </span>
                    <div>
                      <h3 className="font-serif text-lg text-foreground">
                        Sun — your essential motive
                      </h3>
                      <p className="text-sm text-muted-foreground leading-relaxed mt-1">
                        Why you are here. The work that, if undone, leaves
                        everything else feeling decorative.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-4 p-5 bg-card border border-border rounded-xl">
                    <span className="font-mono text-primary text-sm pt-0.5">
                      02
                    </span>
                    <div>
                      <h3 className="font-serif text-lg text-foreground">
                        Moon — what soothes you
                      </h3>
                      <p className="text-sm text-muted-foreground leading-relaxed mt-1">
                        How you metabolise feeling. The conditions under which
                        your nervous system settles enough to do anything else.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-4 p-5 bg-card border border-border rounded-xl">
                    <span className="font-mono text-primary text-sm pt-0.5">
                      03
                    </span>
                    <div>
                      <h3 className="font-serif text-lg text-foreground">
                        Rising — how you arrive
                      </h3>
                      <p className="text-sm text-muted-foreground leading-relaxed mt-1">
                        The doorway people meet first. Not a mask — the angle
                        at which the rest of you enters a room.
                      </p>
                    </div>
                  </li>
                </ol>

                <div className="flex justify-between pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={prevStep}
                    className="gap-2 text-muted-foreground"
                    disabled={upsertProfile.isPending}
                  >
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button
                    type="submit"
                    className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90 px-8"
                    disabled={
                      upsertProfile.isPending ||
                      regenerateFoundation.isPending ||
                      !watch("birthLocationName") ||
                      !watch("dailyName")
                    }
                  >
                    {upsertProfile.isPending ? (
                      <Loader2 className="animate-spin" size={16} />
                    ) : (
                      <>
                        Reveal my Big Three <ArrowRight size={16} />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* Step 7: Generating */}
            {step === GENERATING_STEP && (
              <div className="space-y-8 text-center animate-in fade-in duration-1000">
                <div className="w-24 h-24 mx-auto relative flex items-center justify-center">
                  <div className="absolute inset-0 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
                  <div className="w-16 h-16 border border-primary/40 rounded-full flex items-center justify-center animate-pulse">
                    <div className="w-8 h-8 border border-primary/60 rounded-full" />
                  </div>
                </div>
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">
                    Composing your foundation
                  </h2>
                  <p className="text-muted-foreground font-light max-w-md mx-auto">
                    Sun, Moon, and Rising are being read in conversation with
                    your numerology, Human Design, antahkarana anchors, and
                    shadow seeds. This takes a moment.
                  </p>
                </div>
              </div>
            )}
          </form>
        </Form>
      </div>
    </div>
  );
}

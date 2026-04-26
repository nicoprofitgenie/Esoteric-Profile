import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format } from "date-fns";
import { Loader2, ArrowRight, ArrowLeft, Check, Search, MapPin } from "lucide-react";
import {
  useGetMyProfile,
  useUpsertMyProfile,
  useRegenerateMyFoundation,
  useSearchLocations,
  getSearchLocationsQueryKey,
  getGetMyProfileQueryKey,
  getGetMyFoundationQueryKey,
  getGetMyInsightsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const onboardingSchema = z.object({
  dailyName: z.string().min(1, "Please enter your name."),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please enter a valid date (YYYY-MM-DD)."),
  birthHasTime: z.boolean(),
  birthTime: z.string().optional().nullable(),
  birthLocationName: z.string().min(1, "Please select a birth location."),
  birthLat: z.number(),
  birthLon: z.number(),
  birthTimezone: z.string(),
});

type OnboardingFormValues = z.infer<typeof onboardingSchema>;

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

  const { data: locationsData, isLoading: isLoadingLocations } = useSearchLocations(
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
    },
  });

  const { watch, setValue } = form;
  const birthHasTime = watch("birthHasTime");

  const nextStep = async (fieldsToValidate: (keyof OnboardingFormValues)[]) => {
    const isValid = await form.trigger(fieldsToValidate);
    if (isValid) setStep(s => s + 1);
  };

  const prevStep = () => setStep(s => s - 1);

  const onSubmit = async (data: OnboardingFormValues) => {
    setStep(6); // Generating step
    try {
      await upsertProfile.mutateAsync({ data });
      await regenerateFoundation.mutateAsync();
      
      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: ["/api/me/profile"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me/foundation"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me/insights"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me/daily"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me/calendar"] });
      
      setLocation("/foundation");
    } catch (error) {
      console.error("Failed to save profile", error);
      setStep(5); // Go back to review on error
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground selection:bg-primary/30 selection:text-primary">
      <div className="flex-1 flex flex-col items-center justify-center p-6 max-w-2xl mx-auto w-full">
        
        {/* Progress indicator */}
        {step < 6 && (
          <div className="w-full flex gap-2 mb-12">
            {[1, 2, 3, 4, 5].map(i => (
              <div 
                key={i} 
                className={`h-1 flex-1 rounded-full transition-colors duration-500 ${
                  i <= step ? "bg-primary" : "bg-muted"
                }`} 
              />
            ))}
          </div>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="w-full">
            
            {/* Step 1: Name */}
            {step === 1 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">What name do you use day-to-day?</h2>
                  <p className="text-muted-foreground font-light">This centers your Chaldean numerology reading.</p>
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
                            if (e.key === 'Enter') {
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
                <div className="flex justify-end pt-8">
                  <Button type="button" onClick={() => nextStep(["dailyName"])} className="gap-2">
                    Continue <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 2: Date */}
            {step === 2 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">When were you born?</h2>
                  <p className="text-muted-foreground font-light">Your exact date of entry into the world.</p>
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
                  <Button type="button" variant="ghost" onClick={prevStep} className="gap-2 text-muted-foreground">
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button type="button" onClick={() => nextStep(["birthDate"])} className="gap-2">
                    Continue <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3: Time */}
            {step === 3 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">What time were you born?</h2>
                  <p className="text-muted-foreground font-light">Precise time allows for accurate house placement and Human Design centers.</p>
                </div>
                
                <FormField
                  control={form.control}
                  name="birthHasTime"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border border-border bg-card p-4">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base font-medium">I know my birth time</FormLabel>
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

                {birthHasTime && (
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
                )}

                <div className="flex justify-between pt-8">
                  <Button type="button" variant="ghost" onClick={prevStep} className="gap-2 text-muted-foreground">
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button type="button" onClick={() => nextStep(["birthHasTime", ...(birthHasTime ? ["birthTime" as const] : [])])} className="gap-2">
                    Continue <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 4: Location */}
            {step === 4 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">Where were you born?</h2>
                  <p className="text-muted-foreground font-light">Required to calculate exact planetary positions.</p>
                </div>
                
                <div className="space-y-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
                    <Input 
                      placeholder="Search city, state, country..."
                      className="pl-10 h-14 text-lg bg-card border-border"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      autoFocus
                    />
                    {isLoadingLocations && (
                      <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted-foreground" size={18} />
                    )}
                  </div>

                  {debouncedSearch.length >= 2 && locationsData?.results && (
                    <div className="border border-border rounded-lg bg-card overflow-hidden divide-y divide-border max-h-64 overflow-y-auto">
                      {locationsData.results.length === 0 ? (
                        <div className="p-4 text-center text-muted-foreground text-sm">No locations found.</div>
                      ) : (
                        locationsData.results.map((loc, i) => (
                          <button
                            key={i}
                            type="button"
                            className="w-full text-left px-4 py-3 hover:bg-secondary/50 transition-colors flex items-start gap-3"
                            onClick={() => {
                              setValue("birthLocationName", `${loc.name}, ${loc.country}`);
                              setValue("birthLat", loc.lat);
                              setValue("birthLon", loc.lon);
                              setValue("birthTimezone", loc.timezone);
                              setSearchQuery(`${loc.name}, ${loc.country}`);
                            }}
                          >
                            <MapPin className="text-primary mt-0.5 shrink-0" size={16} />
                            <div>
                              <div className="font-medium text-foreground">{loc.name}</div>
                              <div className="text-xs text-muted-foreground">{loc.country} • {loc.timezone}</div>
                            </div>
                            {watch("birthLocationName") === `${loc.name}, ${loc.country}` && (
                              <Check className="ml-auto text-primary" size={18} />
                            )}
                          </button>
                        ))
                      )}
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
                  <Button type="button" variant="ghost" onClick={prevStep} className="gap-2 text-muted-foreground">
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button type="button" onClick={() => nextStep(["birthLocationName", "birthLat", "birthLon", "birthTimezone"])} className="gap-2" disabled={!watch("birthLocationName")}>
                    Continue <ArrowRight size={16} />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 5: Review */}
            {step === 5 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">Review your details.</h2>
                  <p className="text-muted-foreground font-light">Ensure everything is precise before we generate your foundation.</p>
                </div>
                
                <div className="bg-card border border-border rounded-xl p-6 space-y-6">
                  <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                    <div>
                      <div className="text-sm text-muted-foreground mb-1">Name</div>
                      <div className="font-serif text-lg text-foreground">{watch("dailyName")}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground mb-1">Date</div>
                      <div className="font-medium text-foreground">
                        {watch("birthDate") ? format(new Date(watch("birthDate")), "MMMM d, yyyy") : ""}
                      </div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground mb-1">Time</div>
                      <div className="font-medium text-foreground">
                        {watch("birthHasTime") ? watch("birthTime") : "Unknown"}
                      </div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground mb-1">Location</div>
                      <div className="font-medium text-foreground">{watch("birthLocationName")}</div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between pt-8">
                  <Button type="button" variant="ghost" onClick={prevStep} className="gap-2 text-muted-foreground">
                    <ArrowLeft size={16} /> Edit
                  </Button>
                  <Button type="submit" className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90 px-8" disabled={upsertProfile.isPending}>
                    {upsertProfile.isPending ? <Loader2 className="animate-spin" size={16} /> : "Synthesize"}
                  </Button>
                </div>
              </div>
            )}

            {/* Step 6: Generating */}
            {step === 6 && (
              <div className="space-y-8 text-center animate-in fade-in duration-1000">
                <div className="w-24 h-24 mx-auto relative flex items-center justify-center">
                  <div className="absolute inset-0 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
                  <div className="w-16 h-16 border border-primary/40 rounded-full flex items-center justify-center animate-pulse">
                    <div className="w-8 h-8 border border-primary/60 rounded-full" />
                  </div>
                </div>
                <div className="space-y-3">
                  <h2 className="text-3xl font-serif">Generating your foundation</h2>
                  <p className="text-muted-foreground font-light max-w-md mx-auto">
                    We are weaving together your astrology, numerology, human design, and shadow seeds. This requires deep computation.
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
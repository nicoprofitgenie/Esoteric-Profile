import { useState } from "react";
import { Loader2, MoonStar } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMyProfile,
  useUpsertMyProfile,
  getGetMyProfileQueryKey,
} from "@workspace/api-client-react";

import { Switch } from "@/components/ui/switch";

export default function Settings() {
  const queryClient = useQueryClient();
  const { data: profileEnv, isLoading } = useGetMyProfile();
  const profile = profileEnv?.profile ?? null;
  const upsertProfile = useUpsertMyProfile();
  const [error, setError] = useState<string | null>(null);

  // Treat "never asked" (null) as off in this surface — the onboarding
  // copy talks about turning the feature ON, so a null answer reads
  // naturally as "not enabled". Toggling persists an explicit boolean.
  const vitalityEnabled = profile?.vitalityGuidanceEnabled === true;

  const setVitality = async (next: boolean) => {
    if (!profile) return;
    setError(null);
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
          vitalityGuidanceEnabled: next,
        },
      });
      // Refresh the profile cache so other surfaces (Calendar column,
      // cell badges, dialog recommendation) flip immediately without a
      // page reload.
      await queryClient.invalidateQueries({
        queryKey: getGetMyProfileQueryKey(),
      });
    } catch (err) {
      console.error("Failed to update vitality preference", err);
      setError(
        "We couldn't save that just now. Please try again in a moment.",
      );
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-10 animate-in fade-in duration-700 pb-20">
      <header className="space-y-2">
        <h1 className="text-3xl font-serif text-foreground">Settings</h1>
        <p className="text-muted-foreground font-light text-sm">
          Adjust how the reading shows up for you.
        </p>
      </header>

      <section
        className="space-y-6"
        aria-labelledby="calendar-preferences-heading"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full border border-primary/30 flex items-center justify-center bg-primary/5">
            <MoonStar className="text-primary" size={18} />
          </div>
          <div>
            <h2
              id="calendar-preferences-heading"
              className="text-xl font-serif text-foreground"
            >
              Calendar preferences
            </h2>
            <p className="text-xs text-muted-foreground font-light">
              The energy-practice opt-in from your onboarding.
            </p>
          </div>
        </div>

        {/* Same framing as the onboarding "Energy practice" step so the
            question is recognisable to anyone who saw it once already. */}
        <div className="space-y-4 text-muted-foreground font-light leading-relaxed text-sm">
          <p>
            Across Taoist and Tantric lineages, the lunar cycle is read as a
            tide of vitality. The waxing half of the month (First Quarter
            through Full Moon) is when the body is invited to{" "}
            <em>gather and store</em>; the waning half (Full Moon through New)
            is when it can <em>spend and release</em> without depletion.
          </p>
          <p>
            If you turn this on, your Calendar will mark each day as{" "}
            <span className="text-foreground">Conserve</span>,{" "}
            <span className="text-foreground">Release</span>, or{" "}
            <span className="text-foreground">Neutral</span>, with Full-Moon
            days flagged as the peak conservation window. No other behaviour
            changes — your Resonance score and sacred windows stay exactly the
            same.
          </p>
        </div>

        <div className="flex flex-row items-center justify-between rounded-lg border border-border bg-card p-4">
          <div className="space-y-0.5">
            <label
              htmlFor="vitality-toggle"
              className="text-base font-medium text-foreground"
            >
              Show vitality guidance on my calendar?
            </label>
            <p className="text-xs text-muted-foreground font-light">
              Toggling off hides the Vitality column and cell badges right
              away.
            </p>
          </div>
          <Switch
            id="vitality-toggle"
            checked={vitalityEnabled}
            onCheckedChange={setVitality}
            disabled={!profile || upsertProfile.isPending}
            aria-label="Show vitality guidance on my calendar?"
            data-testid="settings-vitality-toggle"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="text-sm text-destructive"
            data-testid="settings-vitality-error"
          >
            {error}
          </p>
        )}
      </section>
    </div>
  );
}

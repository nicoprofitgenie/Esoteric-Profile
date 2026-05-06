import { useEffect, useRef } from "react";
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk } from '@clerk/react';
import { dark } from '@clerk/themes';
import { Switch, Route, useLocation, Router as WouterRouter, Redirect } from 'wouter';
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import Landing from "@/pages/landing";
import Onboarding from "@/pages/onboarding";
import Today from "@/pages/today";
import Chart from "@/pages/chart";
import Foundation from "@/pages/foundation";
import CalendarPage from "@/pages/calendar";
import Settings from "@/pages/settings";
import AdminFoundationAudits from "@/pages/admin-foundation-audits";
import AdminFoundationAuditDetail from "@/pages/admin-foundation-audit-detail";
import Layout from "@/components/layout";
import NotFound from "@/pages/not-found";

import { useGetMyProfile, getGetMyProfileQueryKey } from "@workspace/api-client-react";

const queryClient = new QueryClient();

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const clerkAppearance = {
  baseTheme: dark,
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "hsl(40 70% 50%)",
    colorForeground: "hsl(45 40% 90%)",
    colorMutedForeground: "hsl(45 20% 65%)",
    colorDanger: "hsl(0 62.8% 30.6%)",
    colorBackground: "hsl(230 40% 8%)",
    colorInput: "hsl(230 30% 15%)",
    colorInputForeground: "hsl(45 40% 90%)",
    colorNeutral: "hsl(230 30% 15%)",
    fontFamily: "'Inter', sans-serif",
    borderRadius: "0.25rem",
  },
  elements: {
    rootBox: "w-full",
    cardBox: "bg-[#0d0e15] border border-[#1a1b26] rounded-md w-[440px] max-w-full overflow-hidden",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-2xl font-serif text-[#e6e1d6]",
    headerSubtitle: "text-[#a39f96]",
    socialButtonsBlockButtonText: "text-[#e6e1d6] font-medium",
    formFieldLabel: "text-[#e6e1d6] font-medium",
    footerActionLink: "text-[#d99f26] hover:text-[#e6b34d]",
    footerActionText: "text-[#a39f96]",
    dividerText: "text-[#a39f96]",
    identityPreviewEditButton: "text-[#d99f26]",
    formFieldSuccessText: "text-[#d99f26]",
    alertText: "text-[#e6e1d6]",
    logoBox: "mb-4",
    logoImage: "w-12 h-12 object-contain",
    socialButtonsBlockButton: "border-[#1a1b26] bg-[#141520] hover:bg-[#1a1b26]",
    formButtonPrimary: "bg-[#d99f26] text-[#08090d] hover:bg-[#e6b34d] font-medium",
    formFieldInput: "bg-[#141520] border-[#1a1b26] text-[#e6e1d6]",
    footerAction: "mt-4",
    dividerLine: "bg-[#1a1b26]",
    alert: "bg-[#1a1b26] border-[#2b2c3d]",
    otpCodeFieldInput: "bg-[#141520] border-[#1a1b26] text-[#e6e1d6]",
    formFieldRow: "mb-4",
    main: "p-8",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function FullPageLoader() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-background text-primary"
      data-testid="page-loading"
    >
      Loading...
    </div>
  );
}

function SignedInProfileGate({
  whenComplete,
  whenIncomplete,
}: {
  whenComplete: React.ReactNode;
  whenIncomplete: React.ReactNode;
}) {
  const { data: profileEnv, isLoading, isError } = useGetMyProfile({
    query: { retry: false, queryKey: getGetMyProfileQueryKey() },
  });
  if (isLoading) return <FullPageLoader />;
  if (isError) return <>{whenIncomplete}</>;
  return profileEnv?.profile?.onboardingCompleted ? <>{whenComplete}</> : <>{whenIncomplete}</>;
}

function HomeRedirect() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <FullPageLoader />;
  if (!isSignedIn) return <Landing />;
  return (
    <SignedInProfileGate
      whenComplete={<Redirect to="/today" />}
      whenIncomplete={<Redirect to="/onboarding" />}
    />
  );
}

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <FullPageLoader />;
  if (!isSignedIn) return <Redirect to="/" />;
  return (
    <SignedInProfileGate
      whenComplete={
        <Layout>
          <Component />
        </Layout>
      }
      whenIncomplete={<Redirect to="/onboarding" />}
    />
  );
}

/**
 * Admin/operator routes deliberately bypass `SignedInProfileGate` — operators
 * may not have completed onboarding (and shouldn't be forced to before
 * triaging audits). The API itself enforces operator authorisation: a
 * non-operator gets a 403 from `/api/admin/foundation-audits*`, which the
 * page renders as a "Not authorised" message.
 */
function AdminProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <FullPageLoader />;
  if (!isSignedIn) return <Redirect to="/" />;
  return <Component />;
}

function OnboardingRoute() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <FullPageLoader />;
  if (!isSignedIn) return <Redirect to="/" />;
  return (
    <SignedInProfileGate
      whenComplete={<Redirect to="/today" />}
      whenIncomplete={<Onboarding />}
    />
  );
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <Switch>
          <Route path="/" component={HomeRedirect} />
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route path="/onboarding" component={OnboardingRoute} />
          <Route path="/today"><ProtectedRoute component={Today} /></Route>
          <Route path="/chart"><ProtectedRoute component={Chart} /></Route>
          <Route path="/foundation"><ProtectedRoute component={Foundation} /></Route>
          <Route path="/calendar"><ProtectedRoute component={CalendarPage} /></Route>
          <Route path="/settings"><ProtectedRoute component={Settings} /></Route>
          <Route path="/admin/foundation-audits"><AdminProtectedRoute component={AdminFoundationAudits} /></Route>
          <Route path="/admin/foundation-audits/:id"><AdminProtectedRoute component={AdminFoundationAuditDetail} /></Route>
          <Route component={NotFound} />
        </Switch>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <TooltipProvider>
        <ClerkProviderWithRoutes />
        <Toaster />
      </TooltipProvider>
    </WouterRouter>
  );
}

export default App;
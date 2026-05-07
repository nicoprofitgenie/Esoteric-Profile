import { Link, useLocation } from "wouter";
import { UserButton } from "@clerk/react";
import { Calendar, Compass, FileText, LayoutDashboard, Settings as SettingsIcon, ShieldCheck } from "lucide-react";
import {
  useGetMyProfile,
  useGetMyIsOperator,
  getGetMyIsOperatorQueryKey,
  useGetMyFoundation,
  getGetMyFoundationQueryKey,
} from "@workspace/api-client-react";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: profileEnv } = useGetMyProfile();
  // Operator status drives the visibility of the triage link below. We let
  // it default to false on error/loading so non-operators (and any transient
  // failure) never see the link — the API itself is still the source of
  // truth for actual access (it returns 403/503 from /api/admin/*).
  const { data: isOperatorEnv } = useGetMyIsOperator({
    query: {
      retry: false,
      staleTime: 5 * 60 * 1000,
      queryKey: getGetMyIsOperatorQueryKey(),
    },
  });
  const isOperator = isOperatorEnv?.isOperator === true;

  // Background prefetch: GET /me/foundation as soon as any signed-in,
  // onboarded user lands on a protected page. The server's
  // `ensureFoundation` kicks off generation in the background when the
  // reading is missing, so by the time the user clicks the Foundation
  // tab the work is already in flight (or done). Sharing the canonical
  // query key means the Foundation page reads from this cache without
  // re-fetching. We poll while the status is `generating` so the cache
  // becomes `ready` automatically — no second wait when the tab opens.
  // Skip on /foundation itself — that page mounts its own copy of this
  // hook with the same key, and we don't want two observers driving the
  // 4s poll timer.
  const onFoundationPage =
    location === "/foundation" || location.startsWith("/foundation/");
  useGetMyFoundation({
    query: {
      queryKey: getGetMyFoundationQueryKey(),
      enabled:
        profileEnv?.profile?.onboardingCompleted === true && !onFoundationPage,
      retry: false,
      refetchOnWindowFocus: false,
      refetchInterval: (query) =>
        query.state.data?.status === "generating" ? 4000 : false,
    },
  });

  const navItems = [
    { href: "/today", label: "Today", icon: LayoutDashboard, testId: "nav-today" },
    { href: "/chart", label: "Chart", icon: Compass, testId: "nav-chart" },
    { href: "/calendar", label: "Calendar", icon: Calendar, testId: "nav-calendar" },
    { href: "/foundation", label: "Foundation", icon: FileText, testId: "nav-foundation" },
    { href: "/settings", label: "Settings", icon: SettingsIcon, testId: "nav-settings" },
    ...(isOperator
      ? [
          {
            href: "/admin/foundation-audits",
            label: "Audits",
            icon: ShieldCheck,
            testId: "nav-admin-audits",
          },
        ]
      : []),
  ];

  return (
    <div className="flex min-h-screen flex-col md:flex-row bg-background">
      <nav className="flex flex-row md:flex-col border-b md:border-b-0 md:border-r border-border bg-card p-4 md:w-64 shrink-0 justify-between md:justify-start">
        <div className="flex flex-row md:flex-col gap-6 w-full">
          <div className="hidden md:flex items-center gap-3 px-2">
            <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-primary font-serif italic font-bold">
              E
            </div>
            <span className="font-serif text-xl tracking-wide text-foreground">Eso</span>
          </div>

          <div className="flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-visible pb-2 md:pb-0 w-full md:mt-8">
            {navItems.map((item) => {
              const isActive =
                location === item.href || location.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href}>
                  <div
                    data-testid={item.testId}
                    className={`flex items-center gap-3 px-4 py-3 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? "bg-primary/10 text-primary border border-primary/20"
                        : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                    }`}
                  >
                    <Icon size={18} className={isActive ? "text-primary" : "opacity-70"} />
                    <span className="font-medium text-sm">{item.label}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-3 mt-auto md:px-2 pl-4 md:pl-0 shrink-0">
          <UserButton 
            appearance={{
              elements: {
                userButtonAvatarBox: "w-9 h-9 border border-border",
              }
            }} 
          />
          <div className="hidden md:flex flex-col">
            <span className="text-sm font-medium text-foreground">
              {profileEnv?.profile?.dailyName || "User"}
            </span>
          </div>
        </div>
      </nav>

      <main className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto p-4 md:p-8 lg:p-12">
          {children}
        </div>
      </main>
    </div>
  );
}

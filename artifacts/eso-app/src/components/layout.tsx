import { Link, useLocation } from "wouter";
import { UserButton } from "@clerk/react";
import { Calendar, Compass, FileText, LayoutDashboard } from "lucide-react";
import { useGetMyProfile } from "@workspace/api-client-react";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: profileEnv } = useGetMyProfile();

  const navItems = [
    { href: "/today", label: "Today", icon: LayoutDashboard },
    { href: "/chart", label: "Chart", icon: Compass },
    { href: "/calendar", label: "Calendar", icon: Calendar },
    { href: "/foundation", label: "Foundation", icon: FileText },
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
              const isActive = location === item.href;
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href}>
                  <div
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
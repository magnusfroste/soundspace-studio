import { Outlet } from "react-router-dom";
import { ExternalLink, LogOut, Music2, Plug, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NavLink } from "@/components/NavLink";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useAuth } from "@/contexts/AuthContext";

const PLAYER_URL = import.meta.env.VITE_PLAYER_URL as string | undefined;

const navLinkClass =
  "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors";
const navLinkActiveClass = "bg-muted text-foreground";

function Brand() {
  return (
    <div className="flex items-center gap-2">
      <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
        <Music2 className="h-4 w-4 text-primary-foreground" />
      </div>
      <span className="font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
        SoundSpace Studio
      </span>
    </div>
  );
}

/** Shown to a signed-in account that is not one of the catalogue's producers. */
function ProducersOnly() {
  const { user, signOut } = useAuth();
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md text-center space-y-6">
        <div className="flex justify-center">
          <Brand />
        </div>
        <div className="glass rounded-2xl p-6 space-y-3">
          <h1 className="text-lg font-semibold">The studio is for the catalogue's producers</h1>
          <p className="text-sm text-muted-foreground">
            This is where the music in the SoundSpace catalogue is made. Your account
            {user?.email ? ` (${user.email})` : ""} is not set up as a producer.
          </p>
          {PLAYER_URL && (
            <p className="text-sm text-muted-foreground">
              Looking for the music itself?{" "}
              <a href={PLAYER_URL} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                Open the player
              </a>
            </p>
          )}
        </div>
        <Button variant="outline" onClick={() => signOut()}>
          <LogOut className="h-4 w-4 mr-2" />
          Sign out
        </Button>
      </div>
    </div>
  );
}

export function StudioLayout() {
  const { user, role, signOut } = useAuth();

  // The role is read right after sign-in; until then nothing is known about the account.
  if (role === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground text-sm">Loading…</div>
      </div>
    );
  }

  if (role !== "admin") return <ProducersOnly />;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border bg-background/95 backdrop-blur-sm px-4 py-2 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Brand />

        <nav className="flex items-center gap-1">
          <NavLink to="/studio" className={navLinkClass} activeClassName={navLinkActiveClass}>
            <Sparkles className="h-4 w-4" />
            Studio
          </NavLink>
          <NavLink to="/integrations" className={navLinkClass} activeClassName={navLinkActiveClass}>
            <Plug className="h-4 w-4" />
            Integrations
          </NavLink>
          {PLAYER_URL && (
            <a href={PLAYER_URL} target="_blank" rel="noopener noreferrer" className={navLinkClass}>
              <ExternalLink className="h-4 w-4" />
              Open the player
            </a>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <span className="hidden sm:inline text-xs text-muted-foreground truncate max-w-[220px]" title={user?.email ?? undefined}>
            {user?.email}
          </span>
          <ThemeToggle />
          <Button variant="ghost" size="sm" onClick={() => signOut()}>
            <LogOut className="h-4 w-4 mr-1.5" />
            Sign out
          </Button>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6">
        <div className="mx-auto w-full max-w-7xl">
          <ErrorBoundary fallbackMessage="This page encountered an error">
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}

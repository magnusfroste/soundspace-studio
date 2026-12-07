import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

// What the signed-in state and the role are in each test
const state: { session: { user: { id: string; email: string } } | null; role: string | null } = {
  session: null,
  role: null,
};

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      getSession: async () => ({ data: { session: state.session } }),
      signInWithPassword: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: state.role ? { role: state.role } : null, error: null }),
        }),
      }),
    }),
  },
}));
vi.mock("@/pages/Studio", () => ({ default: () => <div>studio page</div> }));
vi.mock("@/pages/Integrations", () => ({ default: () => <div>integrations page</div> }));

import App from "@/App";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

describe("routes", () => {
  beforeEach(() => {
    state.session = null;
    state.role = null;
    vi.stubEnv("VITE_PLAYER_URL", "https://player.example");
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("sends a visitor from / to sign-in, which offers no sign-up", async () => {
    open("/");
    expect(await screen.findByRole("button", { name: "Sign In" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/auth");
    expect(document.body.textContent).not.toMatch(/sign up|create account|create a new account|register/i);
  });

  it("shows a producer the studio with its navigation", async () => {
    state.session = { user: { id: "u1", email: "producer@example.com" } };
    state.role = "admin";
    open("/");
    expect(await screen.findByText("studio page")).toBeInTheDocument();
    expect(window.location.pathname).toBe("/studio");
    expect(screen.getByRole("link", { name: /Integrations/ })).toHaveAttribute("href", "/integrations");
    const player = screen.getByRole("link", { name: /Open the player/ });
    expect(player).toHaveAttribute("target", "_blank");
    expect(screen.getByText("producer@example.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign out/ })).toBeInTheDocument();
  });

  it("shows an account without the admin role one calm page and no studio", async () => {
    state.session = { user: { id: "u2", email: "cafe@example.com" } };
    state.role = "business";
    open("/studio");
    expect(await screen.findByText("The studio is for the catalogue's producers")).toBeInTheDocument();
    expect(screen.queryByText("studio page")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Integrations/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign out/ })).toBeInTheDocument();
  });
});

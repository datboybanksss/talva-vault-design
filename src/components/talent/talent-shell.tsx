import { SHARE_RECIPIENT_TERM_PLURAL_CAPITALISED } from "@/lib/terms";
import { useTalentAgencyLinks } from "@/lib/talent-agency-links";
import { TalVaultIcon, TalVaultWordmark } from "@/components/brand/talvault-logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { HelpMenu } from "@/components/shared/help-menu";
import { type ReactNode, useState, useEffect, useRef } from "react";
import { Link, useRouterState, useNavigate, useRouter } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { UserPlus } from "lucide-react";
import { OnboardingTour } from "@/components/shared/onboarding-tour";
import { useIdleSignOut } from "@/hooks/use-idle-signout";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  getTalentDashboard,
  getTalentBellFeed,
  markTalentNotificationRead,
} from "@/lib/talent.functions";
import { TermsGate } from "@/components/shared/terms-gate";
import { PortalFooter } from "@/components/shared/portal-footer";
import { toast } from "sonner";
import { friendlyError } from "@/lib/friendly-error";
import {
  ChevronLeft,
  LayoutGrid,
  Lock,
  Share2,
  Wallet,
  Settings as SettingsIcon,
  Bell,
  LogOut,
  X,
  ShieldCheck,
  Clock,
  Inbox,
  AlertCircle,
  Menu,
  Receipt,
} from "lucide-react";

type NavItem = {
  to: string;
  label: ReactNode;
  icon: ReactNode;
  badge?: number;
  tag?: string;
  match?: string;
};

const buildManageNav = (
  vaultBadge: number,
  sharesBadge: number,
  showRequests: boolean,
  showBilling: boolean,
): NavItem[] => [
  {
    to: "/talent",
    label: "Dashboard",
    icon: <LayoutGrid />,
    match: "exact",
  },
  { to: "/talent/vault", label: "Vault", icon: <Lock />, badge: vaultBadge },
  {
    to: "/talent/sharing",
    label: SHARE_RECIPIENT_TERM_PLURAL_CAPITALISED,
    icon: <Share2 />,
    badge: sharesBadge,
  },
  // The talent's own quotes and invoices: independent talent, and talent who already use it.
  ...(showBilling
    ? [{ to: "/talent/quotes-invoices", label: "Quotes & invoices", icon: <Receipt /> }]
    : []),
  {
    to: "/talent/budget",
    label: "Budget & Income",
    icon: <Wallet />,
    tag: "Coming soon",
  },
  // Connection requests: shown while linked, or when an agency has asked to
  // connect (so an independent talent can still accept or decline).
  ...(showRequests ? [{ to: "/talent/requests", label: "Requests", icon: <UserPlus /> }] : []),
];

const settings: NavItem[] = [{ to: "/talent/settings", label: "Settings", icon: <SettingsIcon /> }];

/** Where a bell reminder leads when clicked — straight to the item it is about. */
function bellTarget(n: { kind: string; target_type?: string | null; target_id?: string | null }): {
  to: string;
  search?: Record<string, unknown>;
} {
  if (n.kind === "doc_expiring" && n.target_id) {
    return n.target_type === "shared_document"
      ? { to: "/talent/vault", search: { tab: "agency", view: "folder", doc: n.target_id } }
      : { to: "/talent/vault", search: { tab: "private", doc: n.target_id } };
  }
  if (n.kind === "share_expiring") return { to: "/talent/sharing" };
  if (n.kind === "uploads_paused") return { to: "/talent/settings", search: { tab: "account" } };
  if (n.kind === "new_device_signin") return { to: "/talent/settings", search: { tab: "account" } };
  return { to: "/talent/notifications" };
}

type ActionItem = {
  key: string;
  type: "request" | "reminder";
  title: string;
  detail: string;
  tone: "amber" | "purple";
  targetType?: string | null;
  targetId?: string | null;
  notificationId?: string;
  requestId?: string;
  linkId?: string;
};

/** Straight to where the action is done. */
function actionTarget(a: ActionItem): { to: string; search?: Record<string, unknown> } {
  if (a.type === "request" && a.requestId)
    return {
      to: "/talent/vault",
      search: {
        tab: "agency",
        view: "requests",
        request: a.requestId,
        ...(a.linkId ? { link: a.linkId } : {}),
      },
    };
  if (a.targetType === "shared_document" && a.targetId)
    return { to: "/talent/vault", search: { tab: "agency", view: "folder", doc: a.targetId } };
  if (a.targetType === "private_document" && a.targetId)
    return { to: "/talent/vault", search: { tab: "private", doc: a.targetId } };
  return { to: "/talent/notifications" };
}

export function TalentShell({ children }: { children: ReactNode }) {
  useIdleSignOut();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const wrapRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const loadDash = useServerFn(getTalentDashboard);
  const {
    data: dash,
    isError: dashFailed,
    refetch: refetchDash,
    isFetching: dashFetching,
  } = useQuery({ queryKey: ["talent", "dashboard"], queryFn: () => loadDash() });
  // A failed dashboard read (whole or partial) is raised here in the bell —
  // never as a banner on the page.
  const dashPartial = dashFailed || (dash?.failedParts?.length ?? 0) > 0;

  const vaultBadge = (dash?.privateDocs ?? 0) + (dash?.sharedDocs ?? 0);
  const sharesBadge = dash?.activeShares ?? 0;
  // Reminder-engine notifications (unread) — surfaced in the bell AND as a
  // badge on the Dashboard nav item so a pending reminder is visible at a glance.
  const loadBell = useServerFn(getTalentBellFeed);
  const markReadFn = useServerFn(markTalentNotificationRead);
  const { data: bell } = useQuery({
    queryKey: ["talent", "bell-feed"],
    queryFn: () => loadBell(),
  });
  const bellItems = bell?.enabled ? (bell.items ?? []) : [];

  // "Action needed" = things the talent must do (agency requests incl.
  // resubmissions, expiring documents). They come from the same rules and
  // thresholds as before and stay until done, not just until read.
  const actions = dash?.todo ?? [];
  const infoItems = bellItems.filter((n) => n.kind !== "doc_expiring");
  const bellCount = actions.length + infoItems.length + (dashPartial ? 1 : 0);
  const agencyLinks = useTalentAgencyLinks();
  const billingAccess = useRouterState({
    select: (s) =>
      (
        s.matches.find((m) => m.routeId === "/talent")?.loaderData as
          | { billingAccess?: boolean }
          | undefined
      )?.billingAccess === true,
  });
  const manage = buildManageNav(
    vaultBadge,
    sharesBadge,
    // A failed read keeps agency items visible rather than guessing "independent".
    agencyLinks.isError ||
      !!agencyLinks.data?.hasActiveLink ||
      (agencyLinks.data?.pendingConnectionRequests ?? 0) > 0,
    billingAccess,
  );

  async function markNotificationRead(id: string) {
    try {
      await markReadFn({ data: { id, read: true } });
      void queryClient.invalidateQueries({ queryKey: ["talent", "bell-feed"] });
      void queryClient.invalidateQueries({ queryKey: ["talent", "notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["talent", "dashboard"] });
    } catch (e) {
      toast.error(
        friendlyError(e, "We couldn't mark this notification as read. Please try again."),
      );
    }
  }

  // Loader data from /talent route: { profile, link, agency }
  const rootMatch = useRouterState({
    select: (s) => s.matches.find((m) => m.routeId === "/talent"),
  });
  const ctx = (rootMatch?.loaderData ?? null) as {
    profile: { full_name: string; email: string | null } | null;
    agency: { name: string } | null;
  } | null;
  const displayName = ctx?.profile?.full_name ?? "Talent";
  const initials =
    displayName
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "T";
  const activeAgencies = (agencyLinks.data?.relationships ?? []).filter(
    (r) => r.state === "active",
  );
  const agencyName = agencyLinks.isError
    ? "Agency details unavailable"
    : !agencyLinks.data
      ? ""
      : activeAgencies.length
        ? activeAgencies.map((r) => r.agencyName).join(", ")
        : "Independent talent";

  async function handleSignOut() {
    try {
      await queryClient.cancelQueries();
      queryClient.clear();
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      void router.invalidate();
      void navigate({ to: "/auth", replace: true });
    } catch (e) {
      toast.error(friendlyError(e, "We couldn't sign you out. Please try again."));
    }
  }

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setBellOpen(false);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const isActive = (item: NavItem) => {
    if (item.match === "exact") return pathname === item.to;
    return pathname === item.to || pathname.startsWith(item.to + "/");
  };

  const renderNav = (items: NavItem[]) =>
    items.map((item) => (
      <Link
        key={item.to}
        to={item.to}
        data-tour={item.to}
        onClick={() => setMobileOpen(false)}
        className={`tvp-nav-item${isActive(item) ? " tvp-active" : ""}`}
      >
        <span className="shrink-0">{item.icon}</span>
        <span className="tvp-nav-label">
          {item.label}
          {item.tag && <span className="tvp-nav-tag">{item.tag}</span>}
        </span>
        {item.badge !== undefined && <span className="tvp-nav-badge">{item.badge}</span>}
      </Link>
    ));

  return (
    <div
      className={`tv-app${collapsed ? " tv-collapsed" : ""}${mobileOpen ? " tv-mobile-open" : ""}`}
    >
      <div
        className="tvp-mobile-backdrop"
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />
      <aside className="tvp-sidebar">
        <button
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="tvp-collapse-btn"
          onClick={() => setCollapsed((c) => !c)}
          aria-label="Toggle sidebar"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <Link to="/talent" className="tvp-brand">
          <div className="tvp-brand-mark">
            <TalVaultIcon variant="white" style={{ height: 20, width: 20 }} />
          </div>
          <div className="tvp-brand-copy">
            <TalVaultWordmark variant="white" style={{ height: 19 }} />
            <div className="tvp-brand-sub">TALENT</div>
          </div>
        </Link>

        <div className="tvp-nav-title">MANAGE</div>
        <nav className="tvp-nav">{renderNav(manage)}</nav>

        <div className="tvp-nav-title tvp-settings">SETTINGS</div>
        <nav className="tvp-nav">{renderNav(settings)}</nav>

        <div className="tvp-sidebar-footer">
          <Link
            to="/talent/settings"
            search={{ tab: "account" }}
            className="tvp-avatar"
            aria-label="My account"
            title="My account"
          >
            {initials}
          </Link>
          <Link
            to="/talent/settings"
            search={{ tab: "account" }}
            className="tvp-profile-copy"
            aria-label="My account"
            style={{ textDecoration: "none", color: "inherit" }}
          >
            <div className="tvp-profile-name">{displayName}</div>
            <div className="tvp-profile-role">{agencyName}</div>
          </Link>
          <button
            title="Log out"
            className="tvp-logout"
            aria-label="Log out"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      <main className="tvp-main">
        <div className="flex items-center gap-3 justify-end mb-2" ref={wrapRef}>
          <button
            title="Open navigation"
            type="button"
            className="tvp-mobile-menu-btn"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
            style={{ marginRight: "auto" }}
          >
            <Menu className="h-5 w-5" />
          </button>
          <ThemeToggle />
          <HelpMenu portal="talent" />
          <div className="tvp-notification-wrap">
            <button
              className="tvp-icon-btn"
              onClick={(e) => {
                e.stopPropagation();
                setBellOpen((o) => !o);
              }}
              aria-label="Notifications"
              data-tour="talent-bell"
            >
              <Bell className="h-4 w-4" />
              {bellCount > 0 && <span className="tvp-dot">{bellCount}</span>}
            </button>
            {bellOpen && (
              <div className="tvp-notification-panel">
                <div className="flex items-center justify-between" style={{ marginBottom: 6 }}>
                  <div className="tvp-h2">Reminders</div>
                  <Link
                    to="/talent/notifications"
                    className="tvp-link"
                    onClick={() => setBellOpen(false)}
                    style={{ fontSize: 12 }}
                  >
                    All reminders
                  </Link>
                </div>
                {bellCount === 0 ? (
                  <p className="tvp-muted" style={{ fontSize: 13, padding: "8px 2px" }}>
                    {bell?.enabled === false && actions.length === 0
                      ? "In-app reminders are switched off in Settings → Notifications."
                      : "You're all caught up."}
                  </p>
                ) : null}
                {dashPartial && (
                  <div className="tvp-notification-item" role="status">
                    <div className="tvp-kpi-icon tvp-bg-amber" style={{ width: 32, height: 32 }}>
                      <AlertCircle className="h-4 w-4" />
                    </div>
                    <div>
                      <strong>Part of your dashboard didn’t load</strong>
                      <div className="tvp-muted" style={{ fontSize: 12, marginTop: 2 }}>
                        Your documents are safe. Try again to refresh the numbers.
                      </div>
                      <button
                        type="button"
                        className="tvp-secondary"
                        style={{ marginTop: 8, height: 32, padding: "0 12px", fontSize: 12 }}
                        disabled={dashFetching}
                        onClick={(e) => {
                          e.stopPropagation();
                          void refetchDash();
                        }}
                      >
                        {dashFetching ? "Trying again…" : "Try again"}
                      </button>
                    </div>
                  </div>
                )}
                {actions.length > 0 && (
                  <>
                    <div className="tvp-bell-group">Action needed · {actions.length}</div>
                    {actions.map((n) => {
                      const t = actionTarget(n);
                      return (
                        <Link
                          key={n.key}
                          to={t.to}
                          search={t.search}
                          className="tvp-notification-item"
                          onClick={() => {
                            setBellOpen(false);
                            if (n.notificationId) void markNotificationRead(n.notificationId);
                          }}
                        >
                          <div
                            className={`tvp-kpi-icon tvp-bg-${n.tone}`}
                            style={{ width: 32, height: 32 }}
                          >
                            {n.type === "request" ? (
                              n.tone === "amber" ? (
                                <AlertCircle className="h-4 w-4" />
                              ) : (
                                <Inbox className="h-4 w-4" />
                              )
                            ) : (
                              <Clock className="h-4 w-4" />
                            )}
                          </div>
                          <div>
                            <strong>{n.title}</strong>
                            {n.detail && (
                              <div className="tvp-muted" style={{ fontSize: 12, marginTop: 2 }}>
                                {n.detail}
                              </div>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </>
                )}
                {infoItems.length > 0 && actions.length > 0 && (
                  <div className="tvp-bell-group">Updates</div>
                )}
                {infoItems.map((n) => (
                  <div key={n.id} style={{ position: "relative" }}>
                    <Link
                      to={bellTarget(n).to}
                      search={bellTarget(n).search}
                      className="tvp-notification-item"
                      onClick={() => {
                        setBellOpen(false);
                        void markNotificationRead(n.id);
                      }}
                    >
                      <div
                        className={`tvp-kpi-icon tvp-bg-${n.tone === "purple" ? "purple" : "amber"}`}
                        style={{ width: 32, height: 32 }}
                      >
                        {n.kind === "new_device_signin" ? (
                          <ShieldCheck className="h-4 w-4" />
                        ) : (
                          <Clock className="h-4 w-4" />
                        )}
                      </div>
                      <div style={{ paddingRight: 20 }}>
                        <strong>{n.title}</strong>
                        {n.detail && (
                          <div className="tvp-muted" style={{ fontSize: 12, marginTop: 2 }}>
                            {n.detail}
                          </div>
                        )}
                      </div>
                    </Link>
                    <button
                      title="Mark as read (kept in All reminders)"
                      aria-label="Mark as read"
                      className="tvp-mini-btn"
                      style={{ position: "absolute", top: 8, right: 6 }}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        void markNotificationRead(n.id);
                      }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <Link
            to="/talent/settings"
            search={{ tab: "account" }}
            className="tvp-user-dot"
            aria-label="My account"
            title={displayName || "My account"}
          >
            {initials}
          </Link>
        </div>
        <TermsGate portal="talent">{children}</TermsGate>
        <PortalFooter />
      </main>
      <OnboardingTour portal="talent" />
    </div>
  );
}

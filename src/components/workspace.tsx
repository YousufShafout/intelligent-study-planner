"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  BookOpen,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  GraduationCap,
  Layers3,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeft,
  Settings2,
  Sun,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import { Overview } from "./dashboard/overview";
import { generatePlan, getPlanWarnings } from "@/lib/engine";
import type { PlannerState, Session } from "@/lib/model";
import { clockOptions, dateObject } from "@/lib/metrics";
import {
  decodeWorkspace,
  loadWorkspace,
  newWorkspace,
  saveWorkspace,
  STORAGE_KEY,
  THEME_KEY,
  type SavedWorkspace,
  type WorkspaceKind,
  type WorkspaceSaveStatus,
} from "@/lib/storage";

const Analytics = dynamic(() => import("./dashboard/analytics"));
const CalendarPage = dynamic(() =>
  import("./planning/calendar-page").then((m) => m.CalendarPage),
);
const SubjectsPage = dynamic(() =>
  import("./planning/subjects-page").then((m) => m.SubjectsPage),
);
const SettingsPage = dynamic(() =>
  import("./planning/settings-page").then((m) => m.SettingsPage),
);
const SessionEditor = dynamic(() =>
  import("./planning/session-editor").then((m) => m.SessionEditor),
);
const OnboardingPage = dynamic(() =>
  import("./planning/onboarding-page").then((m) => m.OnboardingPage),
);
const pages = [
  "Overview",
  "Calendar",
  "Subjects",
  "Analytics",
  "Settings",
] as const;
type Page = (typeof pages)[number];
const temporaryNotice =
  "Saved data could not be loaded. You are viewing a temporary workspace. Existing browser data is preserved.";
const unavailableNotice =
  "Browser storage is unavailable. Changes will last for this visit only.";
const conflictNotice =
  "The workspace changed before your edit could be saved. Please try your change again.";
const syncedNotice = "Workspace updated in another tab.";
const clearedNotice = "Planner data was cleared in another tab.";
const icons = {
  Overview: LayoutDashboard,
  Calendar: CalendarDays,
  Subjects: Layers3,
  Analytics: ChartNoAxesColumnIncreasing,
  Settings: Settings2,
};
function pageFromHash(): Page {
  return (
    pages.find((p) => "#" + p.toLowerCase() === window.location.hash) ??
    "Overview"
  );
}

export function Workspace() {
  const [saved, setSaved] = useState<SavedWorkspace | null>(null);
  const current = useRef<SavedWorkspace | null>(null);
  const storedRaw = useRef<string | null>(null);
  const preventWrite = useRef(false);
  const [page, setPage] = useState<Page>("Overview");
  const [clock, setClock] = useState<ReturnType<typeof clockOptions> | null>(
    null,
  );
  const [dark, setDark] = useState(false);
  const [notice, setNotice] = useState("");
  const [externalUpdate, setExternalUpdate] = useState(0);
  const [menu, setMenu] = useState(false);
  const [switcher, setSwitcher] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const workspaceDialog = useRef<HTMLDialogElement>(null);
  function adopt(next: SavedWorkspace) {
    current.current = next;
    setSaved(next);
  }
  function adoptStored(raw: string | null) {
    try {
      const next =
        raw === null ? newWorkspace(clockOptions()) : decodeWorkspace(raw);
      storedRaw.current = raw;
      preventWrite.current = false;
      adopt(next);
      setSessionId(null);
      setExternalUpdate((version) => version + 1);
      setNotice(raw === null ? clearedNotice : syncedNotice);
      return true;
    } catch {
      preventWrite.current = true;
      setNotice(temporaryNotice);
      return false;
    }
  }
  async function update(
    next: SavedWorkspace,
    base: SavedWorkspace,
    userEdit = true,
  ): Promise<WorkspaceSaveStatus> {
    const commit = (): WorkspaceSaveStatus => {
      if (current.current !== base) {
        if (userEdit && !preventWrite.current) setNotice(conflictNotice);
        return "conflict";
      }
      if (preventWrite.current) {
        adopt(next);
        return "temporary";
      }
      try {
        const result = saveWorkspace(localStorage, next, storedRaw.current);
        if (!result.saved) {
          if (adoptStored(result.raw) && userEdit) setNotice(conflictNotice);
          return "conflict";
        }
        storedRaw.current = result.raw;
        adopt(next);
        setNotice("");
        return "saved";
      } catch {
        adopt(next);
        setNotice(unavailableNotice);
        return "temporary";
      }
    };
    if (preventWrite.current || !navigator.locks) return commit();
    return navigator.locks.request(STORAGE_KEY, commit).catch(commit);
  }
  function applyTheme(isDark: boolean) {
    setDark(isDark);
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
  }
  useEffect(() => {
    const options = clockOptions();
    setClock(options);
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const initial = loadWorkspace(raw, options);
      storedRaw.current = raw;
      preventWrite.current = false;
      adopt(initial);
      void update(initial, initial, false);
    } catch {
      preventWrite.current = true;
      adopt(newWorkspace(options));
      setNotice(temporaryNotice);
    }
    try {
      applyTheme(localStorage.getItem(THEME_KEY) === "dark");
    } catch {}
    const syncPage = () => {
      setPage(pageFromHash());
      setMenu(false);
      setSessionId(null);
    };
    syncPage();
    function syncStore(e: StorageEvent) {
      if (e.key !== STORAGE_KEY && e.key !== THEME_KEY && e.key !== null)
        return;
      try {
        if (e.storageArea !== localStorage) return;
        if (e.key === THEME_KEY || e.key === null)
          applyTheme(localStorage.getItem(THEME_KEY) === "dark");
        if (e.key === THEME_KEY) return;
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw !== storedRaw.current || preventWrite.current) adoptStored(raw);
      } catch {}
    }
    let lastDate = options.today;
    const refreshClock = () => {
      const next = clockOptions();
      setClock((previous) =>
        previous?.today === next.today && previous.nowMinute === next.nowMinute
          ? previous
          : next,
      );
      const db = current.current;
      const hasExpiredSession = db?.[db.active].sessions.some(
        (session) =>
          session.status === "planned" &&
          (session.date < next.today ||
            (session.date === next.today && session.end <= next.nowMinute)),
      );
      if (db && (next.today !== lastDate || hasExpiredSession)) {
        lastDate = next.today;
        void update(
          { ...db, [db.active]: generatePlan(db[db.active], next).state },
          db,
          false,
        );
      }
    };
    const tick = window.setInterval(refreshClock, 60000);
    window.addEventListener("focus", refreshClock);
    window.addEventListener("hashchange", syncPage);
    window.addEventListener("storage", syncStore);
    return () => {
      clearInterval(tick);
      window.removeEventListener("focus", refreshClock);
      window.removeEventListener("hashchange", syncPage);
      window.removeEventListener("storage", syncStore);
    };
  }, []);
  useEffect(() => {
    if (menu) drawer.current?.showModal();
    else drawer.current?.close();
  }, [menu]);
  useEffect(() => {
    if (switcher) workspaceDialog.current?.showModal();
    else workspaceDialog.current?.close();
  }, [switcher]);
  const state = saved?.[saved.active];
  const setup = saved?.active === "personal" && !saved.personalReady;
  const warnings = useMemo(
    () =>
      state && clock && page === "Overview" && !setup
        ? getPlanWarnings(state, clock)
        : [],
    [state, clock, page, setup],
  );
  if (!saved || !state || !clock)
    return (
      <main className="loading-screen" aria-busy="true">
        <BookOpen /> Opening Folio…
      </main>
    );
  const isDemo = saved.active === "demo";
  const name = isDemo ? "Example workspace" : "Personal workspace";
  function navigate(next: Page) {
    setPage(next);
    window.location.hash = next.toLowerCase();
    setMenu(false);
    setSessionId(null);
    window.scrollTo(0, 0);
  }
  async function changeWorkspace(which: WorkspaceKind) {
    if (!saved || switching) return;
    setSwitching(true);
    try {
      const result = await update(
        {
          ...saved,
          active: which,
          [which]: generatePlan(saved[which], clockOptions()).state,
        },
        saved,
      );
      setSwitcher(false);
      if (result !== "conflict") navigate("Overview");
    } finally {
      setSwitching(false);
    }
  }
  async function onChange(next: PlannerState): Promise<WorkspaceSaveStatus> {
    if (!saved) return "conflict";
    return update({ ...saved, [saved.active]: next }, saved);
  }
  async function finish(next: PlannerState): Promise<WorkspaceSaveStatus> {
    if (saved?.active !== "personal") return "conflict";
    const result = await update(
      { ...saved, personalReady: true, personal: next },
      saved,
    );
    if (result !== "conflict") navigate("Overview");
    return result;
  }
  function toggleTheme() {
    applyTheme(!dark);
    try {
      localStorage.setItem(THEME_KEY, dark ? "light" : "dark");
    } catch {}
  }
  function workspaceButton() {
    return (
      <button
        className="workspace-btn"
        onClick={() => {
          setMenu(false);
          setSwitcher(true);
        }}
      >
        <span className="workspace-icon">
          <GraduationCap size={19} />
        </span>
        <span>
          <strong>{name}</strong>
          <small>{isDemo ? "A-Level demo" : "Local planner"}</small>
        </span>
        <ChevronsUpDown size={14} />
      </button>
    );
  }
  function navItem(item: Page) {
    const Icon = icons[item];
    return (
      <a
        key={item}
        href={"#" + item.toLowerCase()}
        aria-current={page === item ? "page" : undefined}
        className={"nav-item " + (page === item ? "selected" : "")}
        onClick={(e) => {
          e.preventDefault();
          navigate(item);
        }}
      >
        <Icon size={18} />
        {item}
      </a>
    );
  }
  function sidebar() {
    return (
      <>
        <a
          className="brand"
          href="#overview"
          onClick={() => navigate("Overview")}
        >
          <span>
            <BookOpen size={23} />
          </span>
          Folio
        </a>
        <nav aria-label="Main navigation">{pages.slice(0, 4).map(navItem)}</nav>
        <div className="side-bottom">
          {navItem("Settings")}
          {workspaceButton()}
        </div>
      </>
    );
  }
  const props = { state, onChange, options: clock };
  const selected = sessionId
    ? state.sessions.find((s) => s.id === sessionId)
    : null;
  const workspaceSettings = (
    <section className="workspace-settings panel">
      <h2>Workspace</h2>
      <p>
        {isDemo
          ? "You’re exploring the editable A-Level example. Start a personal plan with your own subjects and availability."
          : "Your personal study plan is saved in this browser. You can revisit the A-Level example at any time."}
      </p>
      <Button
        variant="outline"
        className="outline-button"
        onClick={() => changeWorkspace(isDemo ? "personal" : "demo")}
        disabled={switching}
      >
        {switching
          ? "Opening workspace…"
          : isDemo
            ? "Open personal planner"
            : "Open example workspace"}
        <ChevronRight />
      </Button>
    </section>
  );
  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <aside className="sidebar">{sidebar()}</aside>
      <dialog
        ref={drawer}
        onCancel={() => setMenu(false)}
        className="mobile-drawer"
        aria-label="Navigation"
      >
        <button
          className="close-drawer icon-button"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        >
          <X />
        </button>
        {sidebar()}
      </dialog>
      <dialog
        ref={workspaceDialog}
        className="workspace-dialog"
        onCancel={(event) => {
          if (switching) event.preventDefault();
          else setSwitcher(false);
        }}
        aria-labelledby="workspace-title"
      >
        <header>
          <h2 id="workspace-title">Choose workspace</h2>
          <button
            className="icon-button"
            onClick={() => setSwitcher(false)}
            aria-label="Close workspace selector"
            disabled={switching}
          >
            <X size={18} />
          </button>
        </header>
        {(["demo", "personal"] as const).map((kind) => (
          <button
            key={kind}
            className="space-option"
            onClick={() => changeWorkspace(kind)}
            disabled={switching}
          >
            <GraduationCap size={20} />
            <span>
              <strong>
                {kind === "demo" ? "Example workspace" : "Personal workspace"}
              </strong>
              <small>
                {kind === "demo"
                  ? "Explore four A-Level subjects"
                  : "Plan your own subjects and exams"}
              </small>
            </span>
            {saved.active === kind && <Check size={17} />}
          </button>
        ))}
      </dialog>
      <div className="app-main">
        <header className="topbar">
          <div className="crumb">
            <button
              className="menu-button icon-button"
              aria-label="Open navigation"
              onClick={() => setMenu(true)}
            >
              <Menu size={20} />
            </button>
            <PanelLeft size={15} className="desktop-marker" />
            <button
              className="workspace-crumb"
              onClick={() => setSwitcher(true)}
            >
              Workspace <ChevronDown size={12} />
            </button>
            <span className="crumb-slash">/</span>
            <strong>{setup && page === "Overview" ? "Setup" : page}</strong>
          </div>
          <div className="top-tools">
            <span className="top-date">
              <CalendarDays size={14} />
              {dateObject(clock.today).toLocaleDateString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
            <button
              className="icon-button theme-switch"
              onClick={toggleTheme}
              aria-label={dark ? "Use light mode" : "Use dark mode"}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </header>
        <main
          key={`${saved.active}-${externalUpdate}`}
          id="main"
          className="main-content"
          tabIndex={-1}
        >
          {notice && (
            <div role="status" className="storage-notice">
              {notice}
            </div>
          )}
          {page === "Overview" &&
            (setup ? (
              <OnboardingPage
                {...props}
                onFinish={finish}
                onLoadDemo={() => changeWorkspace("demo")}
              />
            ) : (
              <Overview
                {...props}
                today={clock.today}
                nowMinute={clock.nowMinute}
                warnings={warnings}
                navigate={navigate}
                onSession={(s: Session) => setSessionId(s.id)}
              />
            ))}
          {page === "Calendar" && <CalendarPage {...props} />}
          {page === "Subjects" && <SubjectsPage {...props} />}
          {page === "Analytics" && (
            <Analytics state={state} today={clock.today} />
          )}
          {page === "Settings" && (
            <SettingsPage {...props} workspace={workspaceSettings} />
          )}
        </main>
      </div>
      {selected && (
        <SessionEditor
          {...props}
          session={selected}
          onClose={() => setSessionId(null)}
        />
      )}
    </div>
  );
}

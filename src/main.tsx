import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  ExternalLink,
  LayoutDashboard,
  Plus,
  Radio,
  Search,
  Server,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  people,
  severities,
  statuses,
  serviceHealth,
  type Incident,
  type Snapshot,
} from "./domain";
import type { PublicStatus } from "./public-status";
import "./style.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";

class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function api(path: string, body?: unknown, method = "POST") {
  const response = await fetch(
    path,
    body
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : undefined,
  );
  const result = await response.json();
  if (!response.ok)
    throw new ApiError(
      result.error || "Request failed. Please try again.",
      response.status,
    );
  return result;
}
const time = (date: string) =>
  new Date(date).toLocaleString("en-GB", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
function Badge({ value }: { value: string }) {
  return (
    <span className={"badge " + value.toLowerCase().replaceAll(" ", "-")}>
      <span className="dot" />
      {value}
    </span>
  );
}
function PublicStatusPage() {
  const [data, setData] = useState<PublicStatus>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  async function refresh() {
    setLoading(true);
    setError(false);
    try {
      setData(await api("/api/public/status"));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  const active =
    data?.incidents.filter((incident) => incident.status !== "Resolved")
      .length ?? 0;
  return (
    <div className="public-shell">
      <header className="public-header">
        <a className="brand" href="/">
          <span className="logo">
            <Radio />
          </span>
          relay<span>ops</span>
        </a>
        <a href="/">
          Workspace <ArrowUpRight size={16} />
        </a>
      </header>
      <main>
        <div className="eyebrow">SERVICE STATUS · DEMO</div>
        <h1>
          Clear signals.
          <br />A shared picture.
        </h1>
        <p className="intro">
          Current service health and public incident summaries for the fictional
          Relay workspace.
        </p>
        {loading ? (
          <State kind="loading" />
        ) : error ? (
          <State kind="error" retry={refresh} />
        ) : (
          <>
            <div className={"health-banner " + (active ? "degraded" : "")}>
              <Activity />
              <div>
                <strong>
                  {active
                    ? "Some services are experiencing issues"
                    : "All systems operational"}
                </strong>
                <p>{active} active incidents · Refresh for the latest status</p>
              </div>
              <button onClick={refresh}>Refresh</button>
            </div>
            <h2>Service health</h2>
            <div className="service-grid">
              {data?.services.map((service) => (
                <article className="service-card" key={service.id}>
                  <div className="service-top">
                    <span className="service-icon">
                      <Server size={17} />
                    </span>
                    <Badge value={service.health} />
                  </div>
                  <h3>{service.name}</h3>
                  <p>Current reported service status</p>
                </article>
              ))}
            </div>
            <h2>Incident updates</h2>
            {data?.incidents.length ? (
              data.incidents.map((incident) => (
                <article className="public-incident" key={incident.id}>
                  <div className="row">
                    <Badge value={incident.status} />
                    <span className="muted">
                      INC-{incident.id} · {time(incident.updatedAt)}
                    </span>
                  </div>
                  <h3>{incident.title}</h3>
                  <p>{incident.summary}</p>
                </article>
              ))
            ) : (
              <p>No incidents reported.</p>
            )}
          </>
        )}
        <p className="session-note">
          Hosted demo sessions are browser-specific and expire after one hour or
          a service restart. Use fictional information only.
        </p>
        <footer>
          Demo environment · Fictional services and incidents. No live
          monitoring.
        </footer>
      </main>
    </div>
  );
}
function App() {
  const [data, setData] = useState<Snapshot>();
  const [error, setError] = useState("");
  const [view, setView] = useState("Overview");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Active");
  const [severity, setSeverity] = useState("All severities");
  const [selected, setSelected] = useState<Incident>();
  const [creating, setCreating] = useState(false);
  const dialogSession = useRef(0);
  const renderedSession = dialogSession.current;
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState("Live");
  const dialog = useRef<HTMLDialogElement>(null);
  async function refresh() {
    setError("");
    setLoading(true);
    try {
      setData(await api("/api/snapshot"));
    } catch {
      setError(
        "The workspace could not be loaded. Check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useEffect(() => {
    if (selected || creating) dialog.current?.showModal();
    else dialog.current?.close();
  }, [selected, creating]);
  const incidents = demo === "Empty" ? [] : data?.incidents || [];
  const services = data?.services || [];
  const active = incidents.filter((i) => i.status !== "Resolved");
  const filtered = incidents.filter(
    (i) =>
      (filter === "All" ||
        (filter === "Active"
          ? i.status !== "Resolved"
          : i.status === filter)) &&
      (severity === "All severities" || i.severity === severity) &&
      `${i.title} INC-${i.id} ${services.find((s) => s.id === i.serviceId)?.name} ${i.assignee}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const close = () => {
    dialogSession.current += 1;
    setSelected(undefined);
    setCreating(false);
  };
  async function saved(id: number, session: number) {
    // A dismissed request may finish after another draft has been opened.
    if (session === dialogSession.current) close();
    setNotice(`INC-${id} saved successfully`);
    await refresh();
  }
  const serviceCards = (
    <div className="service-grid">
      {services.map((s, index) => (
        <article className="service-card" key={s.id}>
          <div className="service-top">
            <span className="service-icon">
              <Server size={17} />
            </span>
            <Badge value={serviceHealth(s.id, incidents)} />
          </div>
          <h3>{s.name}</h3>
          <p>{s.description}</p>
          <div className="signal" aria-hidden="true">
            {Array.from({ length: 34 }, (_, i) => (
              <span
                key={i}
                className={
                  serviceHealth(s.id, incidents) !== "Operational" && i > 27
                    ? "warn"
                    : ""
                }
                style={{ opacity: 0.45 + ((i * 7 + index) % 6) * 0.1 }}
              />
            ))}
          </div>
          <div className="service-foot">
            <span>{s.team}</span>
            <span>{s.region}</span>
          </div>
        </article>
      ))}
    </div>
  );
  return (
    <div className="app">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <a className="brand" href="/">
          <span className="logo">
            <Radio />
          </span>
          relay<span>ops</span>
        </a>
        <div className="workspace">
          <span className="workspace-icon">R</span>
          <div>
            Relay workspace<small>Demo environment</small>
          </div>
          <ChevronRight size={16} />
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {[
            ["Overview", LayoutDashboard],
            ["Incidents", Activity],
            ["Services", Server],
          ].map(([label, Icon]) => (
            <button
              className={view === label ? "nav-item active" : "nav-item"}
              key={String(label)}
              onClick={() => setView(String(label))}
            >
              {typeof Icon !== "string" && <Icon size={18} />}
              <span>{String(label)}</span>
              {label === "Incidents" && <b>{active.length}</b>}
            </button>
          ))}
          <a className="nav-item" href="/status">
            <ExternalLink size={18} />
            Status page
            <ArrowUpRight size={14} />
          </a>
        </nav>
        <div className="side-bottom">
          <div className="demo-note">
            <ShieldCheck size={19} />
            <strong>A safe place to practice</strong>
            <p>
              Explore incident response with fictional services and demo data.
            </p>
          </div>
          <div className="profile">
            <span className="avatar">RO</span>
            <div>
              Relay operator
              <small>
                {data?.demo ? "Your demo session" : "Local demo session"}
              </small>
            </div>
          </div>
        </div>
      </aside>
      <div className="content">
        <header className="topbar">
          <span>
            Workspace <ChevronRight size={13} /> <strong>{view}</strong>
          </span>
          <a href="/status">
            View status page <ArrowUpRight size={15} />
          </a>
        </header>
        <main id="main">
          <div className="page-heading">
            <div>
              <div className="eyebrow">RELIABILITY WORKSPACE</div>
              <h1>
                {view === "Overview"
                  ? "Stay ahead of the unexpected."
                  : view === "Incidents"
                    ? "Every incident. One clear picture."
                    : "Your services, at a glance."}
              </h1>
              <p>
                {view === "Overview"
                  ? "The pulse of your services, and the people keeping them running."
                  : view === "Incidents"
                    ? "Coordinate the response, document the recovery, keep everyone informed."
                    : "Service health is derived from active incidents in this workspace."}
              </p>
            </div>
            <button
              className="primary"
              onClick={() => {
                dialogSession.current += 1;
                setCreating(true);
              }}
              disabled={!data}
            >
              <Plus size={17} />
              Declare incident
            </button>
          </div>
          <div className="demo-strip">
            <span>
              <span className="dot" />
              Demo workspace{" "}
              <span className="hide-mobile">
                — all services and records are fictional
              </span>
            </span>
            <label>
              Preview state{" "}
              <select
                aria-label="Preview state"
                value={demo}
                onChange={(e) => setDemo(e.target.value)}
              >
                {["Live", "Loading", "Empty", "Error"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          {data?.demo && (
            <p className="session-note">
              Your own demo workspace. Changes expire after one hour and reset
              when the service restarts or sleeps. Use fictional information
              only.
            </p>
          )}
          <div role="status" className="notice">
            {notice}
          </div>
          {loading || demo === "Loading" ? (
            <State kind="loading" />
          ) : error || demo === "Error" ? (
            <State
              kind="error"
              retry={() => {
                setDemo("Live");
                void refresh();
              }}
            />
          ) : (
            <>
              {view !== "Services" && (
                <div className="metrics">
                  <Metric
                    label="Active incidents"
                    value={String(active.length).padStart(2, "0")}
                    subtitle={
                      active.some((i) => i.severity === "SEV1")
                        ? "Critical response required"
                        : "No critical incidents"
                    }
                    icon={<Activity />}
                  />
                  <Metric
                    label="Services operational"
                    value={`${services.filter((s) => serviceHealth(s.id, incidents) === "Operational").length} / ${services.length}`}
                    subtitle="Across the service catalog"
                    icon={<Server />}
                  />
                  <Metric
                    label="Monitoring recovery"
                    value={String(
                      active.filter((i) => i.status === "Monitoring").length,
                    ).padStart(2, "0")}
                    subtitle="Watching before resolving"
                    icon={<Clock3 />}
                  />
                  <Metric
                    label="Resolved incidents"
                    value={String(
                      incidents.filter((i) => i.status === "Resolved").length,
                    ).padStart(2, "0")}
                    subtitle="In this demo workspace"
                    icon={<Check />}
                  />
                </div>
              )}
              {view !== "Incidents" && (
                <section>
                  <div className="section-heading">
                    <div>
                      <h2>
                        Service health{" "}
                        <span className="count">{services.length}</span>
                      </h2>
                      <p>Current health · illustrative signal bars</p>
                    </div>
                    {view === "Overview" && (
                      <button
                        className="text-button"
                        onClick={() => setView("Services")}
                      >
                        All services <ArrowUpRight size={15} />
                      </button>
                    )}
                  </div>
                  {serviceCards}
                </section>
              )}
              {view !== "Services" && (
                <section>
                  <div className="section-heading">
                    <div>
                      <h2>
                        Incident response{" "}
                        <span className="count">{incidents.length}</span>
                      </h2>
                      <p>From first signal to full recovery.</p>
                    </div>
                    <span className="live-label">
                      <span className="dot" />
                      {data?.demo ? "Session storage" : "Persisted locally"}
                    </span>
                  </div>
                  <div className="incident-panel">
                    <div className="filters">
                      <div className="tabs" aria-label="Incident status filter">
                        {["Active", "All", "Resolved"].map((f) => (
                          <button
                            key={f}
                            aria-pressed={filter === f}
                            className={filter === f ? "selected" : ""}
                            onClick={() => setFilter(f)}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                      <div className="search">
                        <Search size={16} />
                        <input
                          aria-label="Search incidents"
                          placeholder="Search incidents…"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                        />
                      </div>
                      <select
                        aria-label="Severity filter"
                        value={severity}
                        onChange={(e) => setSeverity(e.target.value)}
                      >
                        {["All severities", ...severities].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    {filtered.length ? (
                      <div className="incident-list">
                        {filtered.map((i) => (
                          <button
                            className="incident-row"
                            key={i.id}
                            onClick={() => {
                              dialogSession.current += 1;
                              setSelected(i);
                            }}
                          >
                            <span
                              className={"severity " + i.severity.toLowerCase()}
                            >
                              {i.severity}
                            </span>
                            <span className="incident-title">
                              <strong>{i.title}</strong>
                              <small>
                                INC-{i.id} <span>·</span>{" "}
                                {
                                  services.find((s) => s.id === i.serviceId)
                                    ?.name
                                }{" "}
                                <span>·</span> {time(i.createdAt)}
                              </small>
                            </span>
                            <Badge value={i.status} />
                            <span className="owner">
                              <span className="avatar">
                                {i.assignee
                                  .split(" ")
                                  .map((s) => s[0])
                                  .join("")}
                              </span>
                              <span>{i.assignee}</span>
                            </span>
                            <ChevronRight size={16} />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <State kind="empty" />
                    )}
                    <div className="table-footer">
                      {filtered.length} incident
                      {filtered.length === 1 ? "" : "s"} shown{" "}
                      <span>Changes include a timestamped activity trail</span>
                    </div>
                  </div>
                </section>
              )}
              <div className="bottom-note">
                <CircleHelp size={15} />
                Need the external view?{" "}
                <a href="/status">
                  Open the demo status page <ArrowUpRight size={13} />
                </a>
              </div>
            </>
          )}
          <footer>
            Relay Ops <span>Service reliability, thoughtfully organized.</span>
            <span>{data?.demo ? "DEMO / SANDBOX" : "DEMO / LOCAL"}</span>
          </footer>
        </main>
      </div>
      <dialog
        ref={dialog}
        aria-label={creating ? "Declare an incident" : "Incident details"}
        onCancel={close}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="dialog-top">
          <span className="eyebrow">
            {creating
              ? "NEW INCIDENT"
              : `INC-${selected?.id} · INCIDENT WORKSPACE`}
          </span>
          <button aria-label="Close dialog" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {creating && (
          <IncidentForm
            services={services}
            onSaved={(id) => saved(id, renderedSession)}
          />
        )}{" "}
        {selected && (
          <IncidentDetail
            incident={selected}
            onSaved={(id) => saved(id, renderedSession)}
          />
        )}
      </dialog>
    </div>
  );
}
function Metric({
  label,
  value,
  subtitle,
  icon,
}: {
  label: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
}) {
  return (
    <article className="metric">
      <div>
        {label}
        {icon}
      </div>
      <strong>{value}</strong>
      <p>{subtitle}</p>
    </article>
  );
}
function State({
  kind,
  retry,
}: {
  kind: "empty" | "error" | "loading";
  retry?: () => void;
}) {
  return (
    <div
      className={"state " + kind}
      role={kind === "error" ? "alert" : "status"}
    >
      {kind === "loading" ? (
        <>
          <div className="skeleton" />
          <div className="skeleton" />
          <p>Loading workspace…</p>
        </>
      ) : (
        <>
          <Activity size={28} />
          <h3>
            {kind === "empty"
              ? "Nothing to investigate here."
              : "We lost the signal."}
          </h3>
          <p>
            {kind === "empty"
              ? "No incidents match this view. Try another filter or declare an incident."
              : "We could not load the workspace. Try again; hosted demo sessions may reset."}
          </p>
          {retry && <button onClick={retry}>Try again</button>}
        </>
      )}
    </div>
  );
}
function IncidentForm({
  services,
  onSaved,
}: {
  services: Snapshot["services"];
  onSaved: (id: number) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const f = new FormData(e.currentTarget);
        try {
          const result = await api("/api/incidents", Object.fromEntries(f));
          await onSaved(result.id);
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>Declare an incident</h2>
      <p className="muted">
        Start with what you know. Keep the response moving.
      </p>
      <label>
        Incident title
        <input
          name="title"
          required
          minLength={8}
          maxLength={120}
          autoFocus
          placeholder="Describe the impact in a few words"
        />
      </label>
      <div className="form-grid">
        <label>
          Affected service
          <select name="serviceId">
            {services.map((s) => (
              <option value={s.id} key={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Severity
          <select aria-label="Severity" name="severity" defaultValue="SEV2">
            <option value="SEV1">SEV1 · Critical outage</option>
            <option value="SEV2">SEV2 · Degraded service</option>
            <option value="SEV3">SEV3 · Minor disruption</option>
          </select>
        </label>
      </div>
      <label>
        Incident lead
        <select name="assignee">
          {people.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label>
        Initial update
        <textarea
          name="description"
          required
          minLength={15}
          maxLength={2000}
          placeholder="What is affected? What are you investigating?"
          rows={4}
        />
      </label>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <span>
          Only service and status summaries appear on the demo status page.
        </span>
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Create incident"}
        </button>
      </div>
    </form>
  );
}
function IncidentDetail({
  incident: i,
  onSaved,
}: {
  incident: Incident;
  onSaved: (id: number) => Promise<void>;
}) {
  const [error, setError] = useState<{
    message: string;
    conflict: boolean;
  } | null>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error?.conflict) errorNotice.current?.focus();
  }, [error]);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="detail-title">
        <Badge value={i.severity} />
        <Badge value={i.status} />
      </div>
      <h2>{i.title}</h2>
      <p className="detail-description">{i.description}</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          const f = new FormData(e.currentTarget);
          try {
            await api(
              `/api/incidents/${i.id}`,
              { ...Object.fromEntries(f), version: i.version },
              "PATCH",
            );
            await onSaved(i.id);
          } catch (err) {
            setError({
              message: (err as Error).message,
              conflict: err instanceof ApiError && err.status === 409,
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          <label>
            Status
            <select aria-label="Status" name="status" defaultValue={i.status}>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Incident lead
            <select name="assignee" defaultValue={i.assignee}>
              {people.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Response update
          <textarea
            name="note"
            required
            minLength={5}
            maxLength={2000}
            rows={3}
            placeholder="Share findings, actions taken, or recovery evidence."
          />
        </label>
        {error && (
          <p
            ref={errorNotice}
            role="alert"
            tabIndex={error.conflict ? -1 : undefined}
            className="form-error"
          >
            {error.message}
          </p>
        )}
        <div className="form-actions">
          <span>Every update is recorded in the timeline.</span>
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save update"}
          </button>
        </div>
      </form>
      <div className="timeline">
        <h3>Activity timeline</h3>
        {i.events.map((e) => (
          <article key={e.id}>
            <span className="timeline-dot" />
            <time>{time(e.createdAt)}</time>
            <p>{e.body}</p>
          </article>
        ))}
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {location.pathname === "/status" ? <PublicStatusPage /> : <App />}
  </StrictMode>,
);

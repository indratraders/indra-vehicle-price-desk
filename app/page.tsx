"use client";

import Image from "next/image";
import { type CSSProperties, FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useContentProtection } from "./use-content-protection";
import {
  getAvailableGrades,
  matchesMileageRange,
  mileageRanges,
  type MileageRangeValue,
} from "./vehicle-filters";

type Vehicle = {
  id: number;
  make: string;
  model: string;
  modelCode: string;
  driveType: string;
  grade: string;
  fuel: string;
  color: string;
  kmMin: number;
  kmMax: number;
  year: number;
  price: number;
  discount: number;
  discountNote: string;
  specialPrice: number | null;
  updatedAt: string;
};

type VehicleDraft = Omit<Vehicle, "id" | "updatedAt">;
type AppRole = "admin" | "user";
type AppSession = { role: AppRole; username: string };
type Notification = {
  id: number;
  action: "created" | "updated" | "deleted";
  title: string;
  message: string;
  vehicleLabel: string;
  actor: string;
  isRead: boolean;
  createdAt: string;
};

const emptyDraft: VehicleDraft = {
  make: "",
  model: "",
  modelCode: "",
  driveType: "2WD",
  grade: "",
  fuel: "Petrol",
  color: "",
  kmMin: 0,
  kmMax: 0,
  year: new Date().getFullYear(),
  price: 0,
  discount: 0,
  discountNote: "",
  specialPrice: null,
};
const money = new Intl.NumberFormat("en-LK", {
  style: "currency",
  currency: "LKR",
  maximumFractionDigits: 0,
});

const yearRowColors = [
  { accent: "#2563eb", tint: "#f3f7ff", hover: "#e7f0ff" },
  { accent: "#168255", tint: "#f2faf6", hover: "#e4f5ec" },
  { accent: "#b7791f", tint: "#fff9ed", hover: "#fff1d6" },
  { accent: "#7c3aed", tint: "#f7f3ff", hover: "#eee6ff" },
  { accent: "#c24162", tint: "#fff4f7", hover: "#ffe6ed" },
  { accent: "#0f7b82", tint: "#f1fbfb", hover: "#ddf5f6" },
  { accent: "#58677a", tint: "#f6f8fa", hover: "#edf1f5" },
  { accent: "#c75b12", tint: "#fff6f0", hover: "#ffeadc" },
];

function formatMileage(vehicle: Pick<Vehicle, "kmMin" | "kmMax">) {
  if (vehicle.kmMin === 0 && vehicle.kmMax === 0) return "Not specified";
  if (vehicle.kmMax >= 999999) return `${vehicle.kmMin.toLocaleString()}+ km`;
  return `${vehicle.kmMin.toLocaleString()}–${vehicle.kmMax.toLocaleString()} km`;
}

function formatNotificationTime(value: string) {
  const normalized = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return "Recently";
  return date.toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" });
}

export default function Home() {
  useContentProtection();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [query, setQuery] = useState("");
  const [make, setMake] = useState("All makes");
  const [fuel, setFuel] = useState("All fuels");
  const [grade, setGrade] = useState("All grades");
  const [year, setYear] = useState("All years");
  const [mileageRange, setMileageRange] = useState<MileageRangeValue>("all");
  const [session, setSession] = useState<AppSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginRole, setLoginRole] = useState<AppRole>("user");
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [previewAsStaff, setPreviewAsStaff] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "staff");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<VehicleDraft>(emptyDraft);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  async function loadVehicles() {
    setLoading(true);
    try {
      const response = await fetch("/api/vehicles");
      const data = (await response.json()) as { vehicles?: Vehicle[]; role?: AppRole; username?: string; error?: string };
      if (response.status === 401) {
        setSession(null);
        setVehicles([]);
        throw new Error(data.error ?? "Please sign in again");
      }
      if (!response.ok) throw new Error(data.error ?? "Could not load prices");
      setVehicles(data.vehicles ?? []);
      if (data.role && data.username) setSession({ role: data.role, username: data.username });
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load prices");
    } finally {
      setLoading(false);
    }
  }

  const loadNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (response.status === 403) return;
      const data = (await response.json()) as { notifications?: Notification[]; unreadCount?: number; error?: string };
      if (response.status === 401) {
        setSession(null);
        setVehicles([]);
        return;
      }
      if (!response.ok) throw new Error(data.error ?? "Could not load notifications");
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch (notificationError) {
      console.error(notificationError);
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        const data = (await response.json()) as { authenticated?: boolean; role?: AppRole; username?: string };
        if (data.authenticated && data.role && data.username) {
          setSession({ role: data.role, username: data.username });
          await loadVehicles();
        }
      } finally {
        setAuthLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (session?.role !== "user") return;

    const initialRefresh = window.setTimeout(() => void loadNotifications(), 0);
    const refreshTimer = window.setInterval(() => void loadNotifications(), 30_000);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(refreshTimer);
    };
  }, [session?.role, loadNotifications]);

  const effectiveRole: AppRole = session?.role === "admin" && !previewAsStaff ? "admin" : "user";

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setLoginLoading(true);
    setLoginError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: loginRole, username: loginUsername, password: loginPassword }),
      });
      const data = (await response.json()) as { authenticated?: boolean; role?: AppRole; username?: string; error?: string };
      if (!response.ok || !data.authenticated || !data.role || !data.username) {
        throw new Error(data.error ?? "Could not sign in");
      }
      setSession({ role: data.role, username: data.username });
      setLoginPassword("");
      setPreviewAsStaff(false);
      await loadVehicles();
    } catch (loginFailure) {
      setLoginError(loginFailure instanceof Error ? loginFailure.message : "Could not sign in");
    } finally {
      setLoginLoading(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    setSession(null);
    setVehicles([]);
    setShowForm(false);
    setPreviewAsStaff(false);
    setLoginPassword("");
    setError("");
    setNotifications([]);
    setUnreadCount(0);
    setShowNotifications(false);
  }

  async function toggleNotifications() {
    const opening = !showNotifications;
    setShowNotifications(opening);
    if (opening) await loadNotifications();
  }

  async function markAllNotificationsRead() {
    const response = await fetch("/api/notifications", { method: "PATCH" });
    if (!response.ok) return;
    setNotifications((items) => items.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);
  }

  function setStaffPreview(enabled: boolean) {
    setPreviewAsStaff(enabled);
    setShowForm(false);
    const url = new URL(window.location.href);
    if (enabled) url.searchParams.set("view", "staff");
    else url.searchParams.delete("view");
    window.history.replaceState({}, "", url);
  }

  const grades = getAvailableGrades(vehicles, make);
  const selectedGrade = grade === "All grades" || grades.includes(grade) ? grade : "All grades";

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return vehicles.filter((vehicle) => {
      const matchesText =
        !needle ||
        [
          vehicle.make,
          vehicle.model,
          vehicle.modelCode,
          vehicle.grade,
          vehicle.color,
        ].some((value) => value.toLowerCase().includes(needle));
  
      return (
        matchesText &&
        (make === "All makes" || vehicle.make === make) &&
        (fuel === "All fuels" || vehicle.fuel === fuel) &&
        (selectedGrade === "All grades" ||
          vehicle.grade === selectedGrade) &&
        (year === "All years" || vehicle.year === Number(year)) &&
        matchesMileageRange(vehicle, mileageRange)
      );
    });
  }, [
    vehicles,
    query,
    make,
    fuel,
    selectedGrade,
    year,
    mileageRange,
  ]);


  const makes = [...new Set(vehicles.map((vehicle) => vehicle.make))].sort();
  const fuels = [...new Set(vehicles.map((vehicle) => vehicle.fuel))].sort();
  const years = [...new Set(vehicles.map((vehicle) => vehicle.year))].sort((left, right) => right - left);
  const yearColors = new Map(years.map((vehicleYear, index) => [vehicleYear, yearRowColors[index % yearRowColors.length]]));

  function openNew() {
    setEditingId(null);
    setDraft(emptyDraft);
    setShowForm(true);
  }

  function openEdit(vehicle: Vehicle) {
    const { id, updatedAt, ...vehicleDraft } = vehicle;
    void updatedAt;
    setEditingId(id);
    setDraft(vehicleDraft);
    setShowForm(true);
  }

  async function saveVehicle(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(editingId ? `/api/vehicles/${editingId}` : "/api/vehicles", {
      method: editingId ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(draft),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Could not save vehicle");
      return;
    }
    setShowForm(false);
    await loadVehicles();
  }

  async function deleteVehicle(id: number) {
    if (!window.confirm("Remove this vehicle price record?")) return;
    const response = await fetch(`/api/vehicles/${id}`, { method: "DELETE" });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      setError(data.error ?? "Could not remove vehicle");
      return;
    }
    await loadVehicles();
  }

  if (authLoading) {
    return <main className="login-shell"><div className="login-loading"><span className="login-spinner" /><strong>Opening the price desk…</strong></div></main>;
  }

  if (!session) {
    return (
      <main className="login-shell">
        <section className="login-brand-panel">
          <div className="login-brand"><Image className="brand-logo login-logo" src="/indra-logo.png" alt="Indra Traders" width={1000} height={1000} priority unoptimized /><div><strong>Indra Traders</strong><span>Vehicle Price Desk</span></div></div>
          <div className="login-message"><p className="eyebrow">INTERNAL PRICE DIRECTORY</p><h1>Every vehicle price.<br />One secure desk.</h1><p>Sign in with your assigned account to search current vehicle prices and offers.</p></div>
        </section>
        <section className="login-form-panel">
          <div className="login-card">
            <div className="login-card-heading"><p className="eyebrow">WELCOME BACK</p><h2>Sign in to continue</h2><p>Choose the access type assigned to your account.</p></div>
            <div className="access-selector" role="group" aria-label="Choose access type">
              <button type="button" className={loginRole === "admin" ? "active" : ""} onClick={() => { setLoginRole("admin"); setLoginError(""); }}><span className="access-icon">A</span><span><strong>Administrator</strong><small>Manage and edit prices</small></span></button>
              <button type="button" className={loginRole === "user" ? "active" : ""} onClick={() => { setLoginRole("user"); setLoginError(""); }}><span className="access-icon">U</span><span><strong>User</strong><small>Search and view only</small></span></button>
            </div>
            <form className="login-form" onSubmit={signIn}>
              <label>Username<input autoComplete="username" required value={loginUsername} onChange={(event) => setLoginUsername(event.target.value)} placeholder={loginRole === "admin" ? "Administrator username" : "User username"} /></label>
              <label>Password<input autoComplete="current-password" required type="password" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} placeholder="Enter your password" /></label>
              {loginError && <div className="login-error" role="alert">{loginError}</div>}
              <button className="login-submit" type="submit" disabled={loginLoading}>{loginLoading ? "Signing in…" : `Sign in as ${loginRole === "admin" ? "Administrator" : "User"}`}</button>
            </form>
            <p className="login-help">Need access? Contact the price desk administrator.</p>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <Image className="brand-logo topbar-logo" src="/indra-logo.png" alt="Indra Traders" width={1000} height={1000} priority unoptimized />
        <div className="brand-copy">
          <strong>Indra Traders</strong>
          <span>Vehicle Price Desk</span>
        </div>
        <div className="topbar-actions">
          {session.role === "admin" && <button className="preview-button" onClick={() => setStaffPreview(!previewAsStaff)}>{previewAsStaff ? "Return to admin" : "Preview user view"}</button>}
          {session.role === "user" && <button className="notification-button" type="button" aria-expanded={showNotifications} aria-controls="notifications-panel" onClick={() => void toggleNotifications()}><span className="notification-symbol" aria-hidden="true">!</span><span className="notification-button-label">Notifications</span>{unreadCount > 0 && <strong aria-label={`${unreadCount} unread notifications`}>{unreadCount > 99 ? "99+" : unreadCount}</strong>}</button>}
          <span className={`role-pill ${effectiveRole}`}>{previewAsStaff ? "User preview" : effectiveRole === "admin" ? "Admin access" : "View only"}</span>
          <span className="signed-in-user">{session.username}</span>
          <button className="logout-button" onClick={() => void signOut()}>Sign out</button>
          <span className="avatar">{session.username.slice(0, 2).toUpperCase()}</span>
        </div>
      </header>

      {showNotifications && session.role === "user" && <aside className="notification-panel" id="notifications-panel" role="dialog" aria-modal="false" aria-labelledby="notifications-title">
        <div className="notification-panel-head">
          <div><p className="eyebrow">PRICE DESK UPDATES</p><h2 id="notifications-title">Notifications</h2><span>{unreadCount > 0 ? `${unreadCount} unread` : "You’re all caught up"}</span></div>
          <button className="notification-close" type="button" aria-label="Close notifications" onClick={() => setShowNotifications(false)}>×</button>
        </div>
        <div className="notification-panel-tools">
          <span>Latest administrator changes</span>
          <button type="button" disabled={unreadCount === 0} onClick={() => void markAllNotificationsRead()}>Mark all as read</button>
        </div>
        <div className="notification-list">
          {notificationsLoading && notifications.length === 0 && <div className="notification-empty">Loading updates…</div>}
          {!notificationsLoading && notifications.length === 0 && <div className="notification-empty"><strong>No updates yet</strong><span>New administrator changes will appear here automatically.</span></div>}
          {notifications.map((notification) => <article key={notification.id} className={`notification-item ${notification.action} ${notification.isRead ? "" : "unread"}`}>
            <span className="notification-action-mark" aria-hidden="true">{notification.action === "created" ? "+" : notification.action === "deleted" ? "−" : "↻"}</span>
            <div><div className="notification-title-row"><strong>{notification.title}</strong>{!notification.isRead && <span className="unread-dot" aria-label="Unread" />}</div><p>{notification.message}</p><small>{formatNotificationTime(notification.createdAt)} • by {notification.actor}</small></div>
          </article>)}
        </div>
      </aside>}

      {previewAsStaff && session.role === "admin" && <div className="preview-banner"><span><strong>User view</strong> — all price editing controls are hidden.</span><button onClick={() => setStaffPreview(false)}>Exit preview</button></div>}

      <section className="hero">
        <div>
          <p className="eyebrow">LIVE PRICE DIRECTORY</p>
          <h1>Find the right price.<br />While the customer is still on the line.</h1>
          <p className="hero-copy">A single, fast source of truth for every model, grade and offer across the Indra Traders vehicle range.</p>
        </div>
        <div className="status-card">
          <span className="pulse" />
          <div><strong>Prices are current</strong><span>{vehicles.length} vehicle records available</span></div>
        </div>
      </section>

      <section className="workspace">
        <div className="toolbar">
          <label className="search-box">
            <span>⌕</span>
            <input aria-label="Search vehicles" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search make, model, code, grade or color…" />
            <kbd>⌘ K</kbd>
          </label>
          <select aria-label="Filter by make" value={make} onChange={(event) => { setMake(event.target.value); setGrade("All grades"); }}>
            <option>All makes</option>{makes.map((item) => <option key={item}>{item}</option>)}
          </select>
          <select aria-label="Filter by fuel" value={fuel} onChange={(event) => setFuel(event.target.value)}>
            <option>All fuels</option>{fuels.map((item) => <option key={item}>{item}</option>)}
          </select>
          <select aria-label="Filter by grade" value={selectedGrade} onChange={(event) => setGrade(event.target.value)}>
            <option>All grades</option>{grades.map((item) => <option key={item}>{item}</option>)}
          </select>
          <select aria-label="Filter by year" value={year} onChange={(event) => setYear(event.target.value)}>
            <option>All years</option>{years.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          
          <select
            aria-label="Filter by mileage range"
            value={mileageRange}
            onChange={(event) => setMileageRange(event.target.value as MileageRangeValue)}
          >
            {mileageRanges.map((range) => (
              <option key={range.value} value={range.value}>{range.label}</option>
            ))}
          </select>

          {effectiveRole === "admin" && <button className="primary-button" onClick={openNew}>＋ Add vehicle</button>}
        </div>

        <div className="results-bar">
          <span><strong>{filtered.length}</strong> matching vehicles</span>
          <span className="updated-note">Prices shown in Sri Lankan Rupees (LKR)</span>
        </div>

        {years.length > 0 && <div className="year-legend" aria-label="Vehicle row colors by year"><strong>Year colors</strong><div>{years.map((vehicleYear) => <span key={vehicleYear}><i style={{ backgroundColor: yearColors.get(vehicleYear)?.accent }} />{vehicleYear}</span>)}</div></div>}

        {error && <div className="error-banner">{error}</div>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Vehicle</th><th>Code / Grade</th><th>Specification</th><th>Year / Mileage</th><th>Price</th><th>Discount</th><th>Offer</th>{effectiveRole === "admin" && <th>Manage</th>}</tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={effectiveRole === "admin" ? 8 : 7} className="empty-cell">Loading the latest prices…</td></tr> : filtered.map((vehicle) => {
                const offer = vehicle.specialPrice ?? Math.max(0, vehicle.price - vehicle.discount);
                const yearColor = yearColors.get(vehicle.year) ?? yearRowColors[0];
                const rowStyle = { "--row-accent": yearColor.accent, "--row-tint": yearColor.tint, "--row-hover": yearColor.hover } as CSSProperties;
                return <tr className="vehicle-row" style={rowStyle} key={vehicle.id}>
                  <td><div className="vehicle-name"><span className="make-chip">{vehicle.make.slice(0, 2).toUpperCase()}</span><div><strong>{vehicle.make} {vehicle.model}</strong><span>{vehicle.color}</span></div></div></td>
                  <td><strong>{vehicle.modelCode}</strong><span className="cell-sub">{vehicle.grade}</span></td>
                  <td><span className="spec-pill">{vehicle.driveType}</span><span className="spec-pill muted">{vehicle.fuel}</span></td>
                  <td><strong className="year-badge">{vehicle.year}</strong><span className="cell-sub">{formatMileage(vehicle)}</span></td>
                  <td><strong>{money.format(vehicle.price)}</strong></td>
                  <td>{vehicle.discountNote ? <span className="discount-policy">{vehicle.discountNote}</span> : vehicle.discount > 0 ? <strong className="discount">− {money.format(vehicle.discount)}</strong> : <span className="no-offer">No discount listed</span>}</td>
                  <td>{offer < vehicle.price ? <><strong className="offer-price">{money.format(offer)}</strong><span className="special-label">SPECIAL PRICE</span></> : <span className="no-offer">Standard price</span>}</td>
                  {effectiveRole === "admin" && <td><div className="row-actions"><button aria-label={`Edit ${vehicle.make} ${vehicle.model}`} onClick={() => openEdit(vehicle)}>Edit</button><button className="danger" aria-label={`Delete ${vehicle.make} ${vehicle.model}`} onClick={() => void deleteVehicle(vehicle.id)}>Delete</button></div></td>}
                </tr>;
              })}
              {!loading && filtered.length === 0 && <tr><td colSpan={effectiveRole === "admin" ? 8 : 7} className="empty-cell">No vehicles match those filters.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <footer><span>INDRA TRADERS • INTERNAL USE</span><span>Need help? Contact the price desk administrator.</span></footer>

      {showForm && <div className="modal-backdrop" role="presentation">
        <section className="modal" role="dialog" aria-modal="true" aria-labelledby="vehicle-form-title">
          <div className="modal-head"><div><p className="eyebrow">ADMIN WORKSPACE</p><h2 id="vehicle-form-title">{editingId ? "Update vehicle" : "Add a vehicle"}</h2></div><button className="close-button" onClick={() => setShowForm(false)} aria-label="Close">×</button></div>
          <form onSubmit={saveVehicle}>
            <div className="form-grid">
              {([ ["Make", "make"], ["Model", "model"], ["Model code", "modelCode"], ["Grade", "grade"], ["Color", "color"] ] as const).map(([label, key]) => <label key={key}>{label}<input required value={String(draft[key])} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>)}
              <label className="wide-field">Discount policy / note<input value={draft.discountNote} onChange={(event) => setDraft({ ...draft, discountNote: event.target.value })} placeholder="Example: Below 70 days Rs 100,000; over 70 days Rs 150,000" /></label>
              <label>Drive type<select value={draft.driveType} onChange={(event) => setDraft({ ...draft, driveType: event.target.value })}><option>2WD</option><option>4WD</option><option>AWD</option></select></label>
              <label>Fuel<select value={draft.fuel} onChange={(event) => setDraft({ ...draft, fuel: event.target.value })}><option>Petrol</option><option>Diesel</option><option>Hybrid</option><option>Electric</option></select></label>
              {([ ["Mileage from (km)", "kmMin"], ["Mileage to (km)", "kmMax"], ["Year", "year"], ["Base price (LKR)", "price"], ["Discount amount (LKR)", "discount"], ["Special price (optional)", "specialPrice"] ] as const).map(([label, key]) => <label key={key}>{label}<input type="number" min="0" required={key !== "specialPrice"} value={draft[key] ?? ""} onChange={(event) => setDraft({ ...draft, [key]: event.target.value === "" ? null : Number(event.target.value) })} /></label>)}
            </div>
            <div className="form-actions"><button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancel</button><button className="primary-button" type="submit">Save vehicle</button></div>
          </form>
        </section>
      </div>}
    </main>
  );
}

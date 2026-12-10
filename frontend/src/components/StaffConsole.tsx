"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { AdminStatusBadge, StatusBadge } from "@/components/StatusBadge";
import {
  advanceBookingAdminStatus,
  ApiError,
  fetchBookingQueue,
  fetchClinicBookingQueue,
  fetchClinics,
  fetchCurrentStaff,
  fetchDoctors,
  staffLogin,
  updateBookingAdminStatus,
} from "@/lib/api";
import {
  clearStaffToken,
  formatDateDisplay,
  formatTime12h,
  getTodayIsoDate,
  loadStaffToken,
  saveStaffToken,
} from "@/lib/format";
import type {
  AdminBookingStatus,
  BookingPublic,
  ClinicPublic,
  DoctorWithClinicPublic,
  StaffUserPublic,
} from "@/types/hospital";

const emptySubscribe = () => () => {};
const ADMIN_STATUS_OPTIONS: AdminBookingStatus[] = [
  "waiting",
  "consulting",
  "done",
];

export function StaffConsole() {
  const todayDate = useSyncExternalStore(
    emptySubscribe,
    getTodayIsoDate,
    () => "",
  );
  const storedToken = useSyncExternalStore(
    emptySubscribe,
    loadStaffToken,
    () => "",
  );

  const [tokenOverride, setTokenOverride] = useState<string | null>(null);
  const token = tokenOverride ?? storedToken;

  const [staffUser, setStaffUser] = useState<StaffUserPublic | null>(null);
  const [authChecking, setAuthChecking] = useState(false);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [clinics, setClinics] = useState<ClinicPublic[]>([]);
  const [doctors, setDoctors] = useState<DoctorWithClinicPublic[]>([]);

  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const selectedDate = dateOverride ?? todayDate;
  const [selectedClinicId, setSelectedClinicId] = useState<number | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState<number | null>(null);
  const [includeCancelled, setIncludeCancelled] = useState(false);

  const [queue, setQueue] = useState<BookingPublic[]>([]);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [queueReloadKey, setQueueReloadKey] = useState(0);

  const [updatingRef, setUpdatingRef] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleLogout = useCallback(() => {
    clearStaffToken();
    setTokenOverride("");
    setStaffUser(null);
    setQueue([]);
    setActionError(null);
    setQueueError(null);
  }, []);

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;
    async function verifySession() {
      await Promise.resolve();
      if (!active) {
        return;
      }
      setAuthChecking(true);
      try {
        const me = await fetchCurrentStaff(token);
        if (active) {
          setStaffUser(me);
        }
      } catch (err) {
        if (!active) {
          return;
        }
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
        }
      } finally {
        if (active) {
          setAuthChecking(false);
        }
      }
    }

    void verifySession();
    return () => {
      active = false;
    };
  }, [token, handleLogout]);

  useEffect(() => {
    if (!staffUser) {
      return;
    }

    let active = true;
    async function loadFilters() {
      try {
        const [clinicRows, doctorRows] = await Promise.all([
          fetchClinics(),
          fetchDoctors(),
        ]);
        if (active) {
          setClinics(clinicRows);
          setDoctors(doctorRows);
        }
      } catch {
        // Queue view still functions without filter dropdown metadata.
      }
    }

    void loadFilters();
    return () => {
      active = false;
    };
  }, [staffUser]);

  useEffect(() => {
    if (!token || !staffUser || !selectedDate) {
      return;
    }

    let active = true;
    async function loadQueue() {
      await Promise.resolve();
      if (!active) {
        return;
      }
      setQueueLoading(true);
      setQueueError(null);
      try {
        const items =
          selectedClinicId !== null && selectedDoctorId === null
            ? await fetchClinicBookingQueue(token, selectedClinicId, {
                date: selectedDate,
                includeCancelled,
              })
            : await fetchBookingQueue(token, {
                date: selectedDate,
                clinicId: selectedClinicId,
                doctorId: selectedDoctorId,
                includeCancelled,
              });
        if (active) {
          setQueue(items);
        }
      } catch (err) {
        if (!active) {
          return;
        }
        if (err instanceof ApiError && err.status === 401) {
          handleLogout();
          return;
        }
        setQueueError(
          err instanceof ApiError ? err.message : "Failed to load queue.",
        );
      } finally {
        if (active) {
          setQueueLoading(false);
        }
      }
    }

    void loadQueue();
    return () => {
      active = false;
    };
  }, [
    token,
    staffUser,
    selectedDate,
    selectedClinicId,
    selectedDoctorId,
    includeCancelled,
    queueReloadKey,
    handleLogout,
  ]);

  const filteredDoctors = useMemo(() => {
    if (selectedClinicId === null) {
      return doctors;
    }
    return doctors.filter((doc) => doc.clinic_id === selectedClinicId);
  }, [doctors, selectedClinicId]);

  const queueStats = useMemo(() => {
    const activeItems = queue.filter((item) => item.status !== "cancelled");
    return {
      total: queue.length,
      waiting: activeItems.filter((item) => item.admin_status === "waiting")
        .length,
      consulting: activeItems.filter(
        (item) => item.admin_status === "consulting",
      ).length,
      done: activeItems.filter((item) => item.admin_status === "done").length,
    };
  }, [queue]);

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const response = await staffLogin({
        username: username.trim(),
        password,
      });
      saveStaffToken(response.access_token);
      setTokenOverride(response.access_token);
      setStaffUser(response.staff);
      setPassword("");
    } catch (err) {
      setLoginError(
        err instanceof ApiError ? err.message : "Authentication failed.",
      );
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleAdvanceStatus(booking: BookingPublic) {
    if (!token) {
      return;
    }
    setUpdatingRef(booking.booking_reference);
    setActionError(null);
    try {
      const updated = await advanceBookingAdminStatus(
        token,
        booking.booking_reference,
      );
      setQueue((prev) =>
        prev.map((item) =>
          item.booking_reference === updated.booking_reference ? updated : item,
        ),
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Unable to advance booking status.",
      );
    } finally {
      setUpdatingRef(null);
    }
  }

  async function handleSetStatus(
    booking: BookingPublic,
    targetStatus: AdminBookingStatus,
  ) {
    if (!token || booking.admin_status === targetStatus) {
      return;
    }
    setUpdatingRef(booking.booking_reference);
    setActionError(null);
    try {
      const updated = await updateBookingAdminStatus(
        token,
        booking.booking_reference,
        targetStatus,
      );
      setQueue((prev) =>
        prev.map((item) =>
          item.booking_reference === updated.booking_reference ? updated : item,
        ),
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Unable to update booking queue status.",
      );
    } finally {
      setUpdatingRef(null);
    }
  }

  if (authChecking && !staffUser) {
    return (
      <section className="rounded-lg border border-doom-border bg-doom-armor p-6 text-sm text-doom-muted">
        Checking session...
      </section>
    );
  }

  if (!staffUser) {
    return (
      <section className="mx-auto max-w-md rounded-lg border border-doom-border bg-doom-armor p-6">
        <h2 className="text-base font-semibold text-doom-text">
          Staff Sign In
        </h2>
        <p className="mt-1 text-xs text-doom-muted">
          Use your staff credentials to access the daily queue.
        </p>

        <form onSubmit={handleLoginSubmit} className="mt-5 space-y-3.5">
          <label className="block">
            <span className="text-xs text-doom-muted">Username</span>
            <input
              type="text"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="staff"
              className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 font-mono text-sm text-doom-text placeholder:text-doom-dim focus:border-doom-arc focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs text-doom-muted">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="•••••••••••"
              className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 font-mono text-sm text-doom-text placeholder:text-doom-dim focus:border-doom-arc focus:outline-none"
            />
          </label>

          {loginError && (
            <div className="rounded-md border border-red-900/60 bg-red-950/20 p-3 text-xs text-red-300">
              {loginError}
            </div>
          )}

          <button
            type="submit"
            disabled={loginLoading}
            className="w-full rounded-md bg-doom-cloak px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-doom-arc disabled:opacity-60"
          >
            {loginLoading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-4 border-t border-doom-border pt-4">
          <p className="text-xs text-doom-dim">
            Dev accounts (password: hospital123)
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {["staff", "nurse"].map((acct) => (
              <button
                key={acct}
                type="button"
                onClick={() => {
                  setUsername(acct);
                  setPassword("hospital123");
                }}
                className="rounded-md border border-doom-border bg-doom-obsidian px-2.5 py-1 font-mono text-xs text-doom-muted transition-colors hover:border-doom-border-bright hover:text-doom-glow"
              >
                {acct}
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-doom-border bg-doom-armor p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-doom-border pb-4">
          <div>
            <h2 className="text-base font-semibold text-doom-text">
              {staffUser.full_name}
            </h2>
            <p className="font-mono text-xs text-doom-muted">
              @{staffUser.username} · {staffUser.role}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQueueReloadKey((k) => k + 1)}
              className="rounded-md border border-doom-border-bright bg-doom-plate px-3 py-1.5 text-xs font-medium text-doom-text transition-colors hover:border-doom-arc hover:text-doom-glow"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-md border border-doom-border bg-doom-obsidian px-3 py-1.5 text-xs text-doom-muted transition-colors hover:text-doom-text"
            >
              Sign Out
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-xs text-doom-muted">Date</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => setDateOverride(event.target.value)}
              className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 font-mono text-xs text-doom-text focus:border-doom-arc focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs text-doom-muted">Clinic</span>
            <select
              value={selectedClinicId ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                setSelectedClinicId(value ? Number(value) : null);
                setSelectedDoctorId(null);
              }}
              className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 text-sm text-doom-text focus:border-doom-arc focus:outline-none"
            >
              <option value="">All Clinics</option>
              {clinics.map((clinic) => (
                <option key={clinic.id} value={clinic.id}>
                  {clinic.name} ({clinic.code})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs text-doom-muted">Doctor</span>
            <select
              value={selectedDoctorId ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                setSelectedDoctorId(value ? Number(value) : null);
              }}
              className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 text-sm text-doom-text focus:border-doom-arc focus:outline-none"
            >
              <option value="">All Doctors</option>
              {filteredDoctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-end pb-1.5">
            <span className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-doom-border bg-doom-obsidian px-3 py-2 text-xs text-doom-muted hover:border-doom-border-bright">
              <input
                type="checkbox"
                checked={includeCancelled}
                onChange={(event) => setIncludeCancelled(event.target.checked)}
                className="h-3.5 w-3.5 accent-doom-arc"
              />
              Include cancelled
            </span>
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Total", value: queueStats.total, highlight: false },
            { label: "Waiting", value: queueStats.waiting, highlight: false },
            { label: "Consulting", value: queueStats.consulting, highlight: true },
            { label: "Done", value: queueStats.done, highlight: false },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`rounded-md border px-3.5 py-2.5 ${
                stat.highlight
                  ? "border-doom-arc/50 bg-doom-plate"
                  : "border-doom-border bg-doom-obsidian"
              }`}
            >
              <p className="text-xs text-doom-dim">{stat.label}</p>
              <p
                className={`mt-0.5 font-mono text-xl font-semibold ${
                  stat.highlight ? "text-doom-glow" : "text-doom-text"
                }`}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {actionError && (
        <div className="rounded-md border border-red-900/60 bg-red-950/20 p-3 text-xs text-red-300">
          {actionError}
        </div>
      )}

      {queueError && (
        <div className="rounded-md border border-red-900/60 bg-red-950/20 p-4 text-sm text-red-300">
          {queueError}
        </div>
      )}

      <section className="space-y-3">
        {queueLoading ? (
          <div className="rounded-lg border border-doom-border bg-doom-armor p-6 text-sm text-doom-muted">
            Loading queue...
          </div>
        ) : queue.length === 0 ? (
          <div className="rounded-lg border border-doom-border bg-doom-armor p-8 text-center">
            <p className="text-sm text-doom-muted">
              No appointments found for{" "}
              <span className="font-mono text-doom-text">
                {selectedDate ? formatDateDisplay(selectedDate) : "this date"}
              </span>
              .
            </p>
          </div>
        ) : (
          queue.map((item) => {
            const isCancelled = item.status === "cancelled";
            const isUpdating = updatingRef === item.booking_reference;
            const nextActionLabel =
              item.admin_status === "waiting"
                ? "Start Consulting"
                : item.admin_status === "consulting"
                  ? "Mark Done"
                  : null;

            return (
              <article
                key={item.booking_reference}
                className={`rounded-lg border bg-doom-armor p-4 transition-colors ${
                  item.admin_status === "consulting" && !isCancelled
                    ? "border-doom-arc"
                    : "border-doom-border"
                }`}
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-doom-border-bright bg-doom-obsidian px-2 py-0.5 font-mono text-xs font-medium text-doom-glow">
                        {formatTime12h(item.start_time)} –{" "}
                        {formatTime12h(item.end_time)}
                      </span>
                      <span className="font-mono text-xs text-doom-muted">
                        {item.booking_reference}
                      </span>
                      <StatusBadge status={item.status} />
                      {!isCancelled && (
                        <AdminStatusBadge status={item.admin_status} />
                      )}
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h3 className="text-base font-medium text-doom-text">
                        {item.patient_name}
                      </h3>
                      <span className="font-mono text-xs text-doom-muted">
                        {item.patient_phone}
                      </span>
                      <span className="text-xs text-doom-glow">
                        {item.doctor.name} · {item.clinic.code}
                        {item.doctor.room_number
                          ? ` · Room ${item.doctor.room_number}`
                          : ""}
                      </span>
                    </div>

                    <p className="text-xs text-doom-muted">
                      {item.reason_for_visit}
                    </p>
                  </div>

                  {!isCancelled && (
                    <div className="flex flex-col items-stretch gap-2 sm:items-end">
                      {nextActionLabel && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => void handleAdvanceStatus(item)}
                          className="rounded-md bg-doom-cloak px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-doom-arc disabled:opacity-50"
                        >
                          {isUpdating ? "Updating..." : nextActionLabel}
                        </button>
                      )}

                      <div className="flex flex-wrap gap-1.5">
                        {ADMIN_STATUS_OPTIONS.map((statusOption) => {
                          const active = item.admin_status === statusOption;
                          return (
                            <button
                              key={statusOption}
                              type="button"
                              disabled={isUpdating || active}
                              onClick={() =>
                                void handleSetStatus(item, statusOption)
                              }
                              className={`rounded-md border px-2.5 py-1 text-xs capitalize transition-colors ${
                                active
                                  ? "border-doom-arc bg-doom-plate text-doom-glow"
                                  : "border-doom-border bg-doom-obsidian text-doom-muted hover:text-doom-text disabled:opacity-50"
                              }`}
                            >
                              {statusOption}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import {
  FormEvent,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { AdminStatusBadge, StatusBadge } from "@/components/StatusBadge";
import {
  ApiError,
  cancelBooking,
  fetchDoctors,
  fetchDoctorSlots,
  lookupBooking,
  rescheduleBooking,
} from "@/lib/api";
import {
  formatDateDisplay,
  formatTime12h,
  getTodayIsoDate,
  loadSessionBookingHints,
  saveSessionBookingHint,
  type SessionBookingHint,
} from "@/lib/format";
import type {
  BookingPublic,
  DoctorSlotsPublic,
  DoctorWithClinicPublic,
  SlotItem,
} from "@/types/hospital";

const emptySubscribe = () => () => {};
const EMPTY_HINTS: SessionBookingHint[] = [];

function getSessionHintsJson(): string {
  if (typeof window === "undefined") {
    return "[]";
  }
  return JSON.stringify(loadSessionBookingHints());
}

export function BookingManager() {
  const searchParams = useSearchParams();
  const initialRef = searchParams.get("reference") ?? "";

  const todayDate = useSyncExternalStore(
    emptySubscribe,
    getTodayIsoDate,
    () => "",
  );
  const hintsJson = useSyncExternalStore(
    emptySubscribe,
    getSessionHintsJson,
    () => "[]",
  );
  const [hintsOverride, setHintsOverride] = useState<
    SessionBookingHint[] | null
  >(null);
  const sessionHints = useMemo(() => {
    if (hintsOverride !== null) {
      return hintsOverride;
    }
    try {
      const parsed = JSON.parse(hintsJson);
      return Array.isArray(parsed)
        ? (parsed as SessionBookingHint[])
        : EMPTY_HINTS;
    } catch {
      return EMPTY_HINTS;
    }
  }, [hintsJson, hintsOverride]);

  const [referenceInput, setReferenceInput] = useState(initialRef);
  const [phoneInput, setPhoneInput] = useState("");

  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingPublic | null>(null);

  const [doctors, setDoctors] = useState<DoctorWithClinicPublic[]>([]);

  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDoctorId, setRescheduleDoctorId] = useState<number | null>(
    null,
  );
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleSlots, setRescheduleSlots] =
    useState<DoctorSlotsPublic | null>(null);
  const [rescheduleSlotsLoading, setRescheduleSlotsLoading] = useState(false);
  const [rescheduleSlotsError, setRescheduleSlotsError] = useState<
    string | null
  >(null);
  const [selectedNewSlot, setSelectedNewSlot] = useState<SlotItem | null>(null);

  const [cancellationReason, setCancellationReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadAllDoctors() {
      try {
        const list = await fetchDoctors();
        if (active) {
          setDoctors(list);
        }
      } catch {
        // Optional when rescheduling to another doctor.
      }
    }
    void loadAllDoctors();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!rescheduleOpen || !rescheduleDoctorId || !rescheduleDate) {
      return;
    }

    let active = true;
    async function loadRescheduleSlots() {
      await Promise.resolve();
      if (!active) {
        return;
      }
      setRescheduleSlotsLoading(true);
      setRescheduleSlotsError(null);
      setSelectedNewSlot(null);
      try {
        const result = await fetchDoctorSlots(
          rescheduleDoctorId!,
          rescheduleDate,
          true,
        );
        if (active) {
          setRescheduleSlots(result);
        }
      } catch (err) {
        if (active) {
          setRescheduleSlots(null);
          setRescheduleSlotsError(
            err instanceof ApiError
              ? err.message
              : "Failed to load replacement slots.",
          );
        }
      } finally {
        if (active) {
          setRescheduleSlotsLoading(false);
        }
      }
    }

    void loadRescheduleSlots();
    return () => {
      active = false;
    };
  }, [rescheduleOpen, rescheduleDoctorId, rescheduleDate]);

  async function runLookup(ref: string, phone: string) {
    setLookupLoading(true);
    setLookupError(null);
    setActionError(null);
    setActionNotice(null);
    setRescheduleOpen(false);
    try {
      const record = await lookupBooking(ref, phone);
      setBooking(record);
      setRescheduleDoctorId(record.doctor.id);
      setRescheduleDate(record.appointment_date);
      saveSessionBookingHint({
        booking_reference: record.booking_reference,
        patient_phone: record.patient_phone,
        doctor_name: record.doctor.name,
        appointment_date: record.appointment_date,
        start_time: record.start_time,
      });
      setHintsOverride(loadSessionBookingHints());
    } catch (err) {
      setBooking(null);
      setLookupError(
        err instanceof ApiError ? err.message : "Booking lookup failed.",
      );
    } finally {
      setLookupLoading(false);
    }
  }

  function handleLookupSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runLookup(referenceInput, phoneInput);
  }

  async function handleRescheduleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!booking || !selectedNewSlot || !rescheduleDate) {
      setActionError("Select a new date and available slot first.");
      return;
    }

    setActionLoading(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const updated = await rescheduleBooking(booking.booking_reference, {
        patient_phone: phoneInput.trim() || booking.patient_phone,
        appointment_date: rescheduleDate,
        start_time: selectedNewSlot.start_time,
        doctor_id: rescheduleDoctorId,
      });
      setBooking(updated);
      setRescheduleOpen(false);
      setActionNotice("Appointment rescheduled.");
      saveSessionBookingHint({
        booking_reference: updated.booking_reference,
        patient_phone: updated.patient_phone,
        doctor_name: updated.doctor.name,
        appointment_date: updated.appointment_date,
        start_time: updated.start_time,
      });
      setHintsOverride(loadSessionBookingHints());
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Unable to reschedule booking.",
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCancelBooking() {
    if (!booking) {
      return;
    }

    setActionLoading(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const updated = await cancelBooking(booking.booking_reference, {
        patient_phone: phoneInput.trim() || booking.patient_phone,
        cancellation_reason: cancellationReason.trim() || null,
      });
      setBooking(updated);
      setRescheduleOpen(false);
      setCancellationReason("");
      setActionNotice("Appointment cancelled.");
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Unable to cancel booking.",
      );
    } finally {
      setActionLoading(false);
    }
  }

  const availableRescheduleSlots = useMemo(
    () =>
      rescheduleSlots?.slots.filter((slot) => slot.is_available).length ?? 0,
    [rescheduleSlots],
  );

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-doom-border bg-doom-armor p-5">
        <h2 className="text-sm font-semibold text-doom-text">
          Find Appointment
        </h2>

        <form
          onSubmit={handleLookupSubmit}
          className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"
        >
          <label className="block">
            <span className="text-xs text-doom-muted">Booking Reference</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={24}
              value={referenceInput}
              onChange={(event) =>
                setReferenceInput(event.target.value.toUpperCase())
              }
              placeholder="APT-XXXXXX"
              className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 font-mono text-sm uppercase text-doom-text placeholder:text-doom-dim focus:border-doom-arc focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs text-doom-muted">Patient Phone</span>
            <input
              type="tel"
              required
              minLength={7}
              maxLength={30}
              value={phoneInput}
              onChange={(event) => setPhoneInput(event.target.value)}
              placeholder="+1-555-0199"
              className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 font-mono text-sm text-doom-text placeholder:text-doom-dim focus:border-doom-arc focus:outline-none"
            />
          </label>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={lookupLoading}
              className="w-full rounded-md bg-doom-cloak px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-doom-arc disabled:opacity-60 sm:w-auto"
            >
              {lookupLoading ? "Searching..." : "Look Up"}
            </button>
          </div>
        </form>

        {sessionHints.length > 0 && (
          <div className="mt-4 border-t border-doom-border pt-3.5">
            <p className="text-xs text-doom-dim">Recent in this session</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {sessionHints.map((hint) => (
                <button
                  key={hint.booking_reference}
                  type="button"
                  onClick={() => {
                    setReferenceInput(hint.booking_reference);
                    setPhoneInput(hint.patient_phone);
                    void runLookup(hint.booking_reference, hint.patient_phone);
                  }}
                  className="rounded-md border border-doom-border bg-doom-obsidian px-2.5 py-1 font-mono text-xs text-doom-muted transition-colors hover:border-doom-border-bright hover:text-doom-glow"
                >
                  {hint.booking_reference} · {hint.doctor_name}
                </button>
              ))}
            </div>
          </div>
        )}

        {lookupError && (
          <div className="mt-4 rounded-md border border-red-900/60 bg-red-950/20 p-3 text-xs text-red-300">
            {lookupError}
          </div>
        )}
      </section>

      {booking && (
        <section className="rounded-lg border border-doom-border-bright bg-doom-armor p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-doom-border pb-4">
            <div>
              <p className="text-xs text-doom-muted">Booking Reference</p>
              <h3 className="mt-0.5 font-mono text-xl font-semibold text-doom-glow">
                {booking.booking_reference}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={booking.status} />
              {booking.status !== "cancelled" && (
                <AdminStatusBadge status={booking.admin_status} />
              )}
            </div>
          </div>

          {actionNotice && (
            <div className="mt-4 rounded-md border border-doom-cloak/50 bg-doom-cloak/10 p-3 text-xs text-doom-glow">
              {actionNotice}
            </div>
          )}

          {actionError && (
            <div className="mt-4 rounded-md border border-red-900/60 bg-red-950/20 p-3 text-xs text-red-300">
              {actionError}
            </div>
          )}

          <dl className="mt-4 grid gap-4 rounded-md border border-doom-border bg-doom-obsidian p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs text-doom-dim">Patient</dt>
              <dd className="mt-1 font-medium text-doom-text">
                {booking.patient_name}
              </dd>
              <dd className="font-mono text-xs text-doom-muted">
                {booking.patient_phone}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-doom-dim">Clinic</dt>
              <dd className="mt-1 font-medium text-doom-text">
                {booking.clinic.name}
              </dd>
              <dd className="text-xs text-doom-muted">
                {booking.clinic.location}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-doom-dim">Doctor</dt>
              <dd className="mt-1 font-medium text-doom-text">
                {booking.doctor.name}
              </dd>
              <dd className="text-xs text-doom-muted">
                {booking.doctor.specialty}
                {booking.doctor.room_number
                  ? ` · Room ${booking.doctor.room_number}`
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-doom-dim">Schedule</dt>
              <dd className="mt-1 font-mono text-xs text-doom-text">
                {formatDateDisplay(booking.appointment_date)}
              </dd>
              <dd className="font-mono text-xs text-doom-glow">
                {formatTime12h(booking.start_time)} –{" "}
                {formatTime12h(booking.end_time)}
              </dd>
            </div>
          </dl>

          <div className="mt-4 rounded-md border border-doom-border bg-doom-obsidian p-3.5 text-sm">
            <p className="text-xs text-doom-dim">Reason for Visit</p>
            <p className="mt-1 text-doom-text">{booking.reason_for_visit}</p>
            {booking.cancellation_reason && (
              <p className="mt-2 text-xs text-doom-muted">
                Cancellation reason: {booking.cancellation_reason}
              </p>
            )}
          </div>

          {booking.status === "confirmed" && (
            <div className="mt-5 space-y-4 border-t border-doom-border pt-4">
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setRescheduleOpen((open) => !open);
                    setActionError(null);
                  }}
                  className="rounded-md border border-doom-border-bright bg-doom-plate px-3.5 py-2 text-xs font-medium text-doom-text transition-colors hover:border-doom-arc hover:text-doom-glow"
                >
                  {rescheduleOpen ? "Close Reschedule" : "Reschedule"}
                </button>
              </div>

              {rescheduleOpen && (
                <form
                  onSubmit={handleRescheduleSubmit}
                  className="space-y-4 rounded-md border border-doom-border bg-doom-obsidian p-4"
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs text-doom-muted">Doctor</span>
                      <select
                        value={rescheduleDoctorId ?? booking.doctor.id}
                        onChange={(event) =>
                          setRescheduleDoctorId(Number(event.target.value))
                        }
                        className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-armor px-3 py-2 text-sm text-doom-text focus:border-doom-arc focus:outline-none"
                      >
                        {doctors.length > 0 ? (
                          doctors.map((doc) => (
                            <option key={doc.id} value={doc.id}>
                              {doc.name} ({doc.clinic.code})
                            </option>
                          ))
                        ) : (
                          <option value={booking.doctor.id}>
                            {booking.doctor.name}
                          </option>
                        )}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-xs text-doom-muted">New Date</span>
                      <input
                        type="date"
                        min={todayDate || undefined}
                        value={rescheduleDate}
                        onChange={(event) =>
                          setRescheduleDate(event.target.value)
                        }
                        className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-armor px-3 py-2 font-mono text-sm text-doom-text focus:border-doom-arc focus:outline-none"
                      />
                    </label>
                  </div>

                  {rescheduleSlotsLoading ? (
                    <p className="text-xs text-doom-muted">Loading slots...</p>
                  ) : rescheduleSlotsError ? (
                    <p className="text-xs text-red-300">
                      {rescheduleSlotsError}
                    </p>
                  ) : !rescheduleSlots || rescheduleSlots.slots.length === 0 ? (
                    <p className="text-xs text-doom-muted">
                      No slots available on this date.
                    </p>
                  ) : (
                    <div>
                      <p className="mb-2 text-xs text-doom-muted">
                        {availableRescheduleSlots} open slots on{" "}
                        {formatDateDisplay(rescheduleDate)}
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {rescheduleSlots.slots.map((slot) => {
                          const selected =
                            selectedNewSlot?.start_time === slot.start_time;
                          return (
                            <button
                              key={slot.start_time}
                              type="button"
                              disabled={!slot.is_available}
                              onClick={() => setSelectedNewSlot(slot)}
                              className={`rounded-md border px-3 py-2 font-mono text-xs transition-colors ${
                                !slot.is_available
                                  ? "cursor-not-allowed border-doom-border/50 text-doom-dim line-through opacity-50"
                                  : selected
                                    ? "border-doom-arc bg-doom-cloak font-semibold text-white"
                                    : "border-doom-border-bright bg-doom-armor text-doom-text hover:border-doom-arc hover:text-doom-glow"
                              }`}
                            >
                              {formatTime12h(slot.start_time)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={actionLoading || !selectedNewSlot}
                    className="rounded-md bg-doom-cloak px-4 py-2 text-xs font-semibold text-white hover:bg-doom-arc disabled:cursor-not-allowed disabled:bg-doom-plate disabled:text-doom-dim"
                  >
                    {actionLoading ? "Updating..." : "Save New Slot"}
                  </button>
                </form>
              )}

              <div className="rounded-md border border-doom-border bg-doom-obsidian p-4">
                <p className="text-xs text-doom-muted">Cancel Appointment</p>
                <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
                  <input
                    type="text"
                    maxLength={300}
                    value={cancellationReason}
                    onChange={(event) =>
                      setCancellationReason(event.target.value)
                    }
                    placeholder="Optional reason..."
                    className="flex-1 rounded-md border border-doom-border bg-doom-armor px-3 py-2 text-sm text-doom-text placeholder:text-doom-dim focus:border-doom-arc focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleCancelBooking()}
                    className="rounded-md border border-red-900/70 bg-red-950/30 px-4 py-2 text-xs font-medium text-red-300 transition-colors hover:border-red-700 hover:bg-red-950/50 disabled:opacity-50"
                  >
                    {actionLoading ? "Cancelling..." : "Cancel Booking"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

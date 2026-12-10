"use client";

import Link from "next/link";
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
  ApiError,
  createBooking,
  fetchClinics,
  fetchDoctors,
  fetchDoctorSlots,
} from "@/lib/api";
import {
  addDaysIso,
  countPhoneDigits,
  formatDateDisplay,
  formatTime12h,
  getTodayIsoDate,
  saveSessionBookingHint,
} from "@/lib/format";
import type {
  BookingPublic,
  ClinicPublic,
  DoctorSlotsPublic,
  DoctorWithClinicPublic,
  SlotItem,
} from "@/types/hospital";

const emptySubscribe = () => () => {};

export function BookingWizard() {
  const todayDate = useSyncExternalStore(
    emptySubscribe,
    getTodayIsoDate,
    () => "",
  );

  const [clinics, setClinics] = useState<ClinicPublic[]>([]);
  const [doctors, setDoctors] = useState<DoctorWithClinicPublic[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogReloadKey, setCatalogReloadKey] = useState(0);

  const [selectedClinicId, setSelectedClinicId] = useState<number | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState<number | null>(null);
  const [dateOverride, setDateOverride] = useState<string | null>(null);
  const selectedDate = dateOverride ?? todayDate;

  const [slotsData, setSlotsData] = useState<DoctorSlotsPublic | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);

  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [reasonForVisit, setReasonForVisit] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] =
    useState<BookingPublic | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const [clinicRows, doctorRows] = await Promise.all([
          fetchClinics(),
          fetchDoctors(),
        ]);
        if (!active) {
          return;
        }
        setClinics(clinicRows);
        setDoctors(doctorRows);
        setCatalogError(null);
        if (clinicRows.length > 0) {
          setSelectedClinicId((prev) => prev ?? clinicRows[0].id);
        }
      } catch (err) {
        if (!active) {
          return;
        }
        setCatalogError(
          err instanceof ApiError
            ? err.message
            : "Failed to load clinics and doctors.",
        );
      } finally {
        if (active) {
          setCatalogLoading(false);
        }
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [catalogReloadKey]);

  const handleRetryCatalog = useCallback(() => {
    setCatalogLoading(true);
    setCatalogError(null);
    setCatalogReloadKey((k) => k + 1);
  }, []);

  const filteredDoctors = useMemo(() => {
    if (selectedClinicId === null) {
      return doctors;
    }
    return doctors.filter((doc) => doc.clinic_id === selectedClinicId);
  }, [doctors, selectedClinicId]);

  const activeDoctorId = useMemo(() => {
    if (filteredDoctors.length === 0) {
      return null;
    }
    if (
      selectedDoctorId !== null &&
      filteredDoctors.some((doc) => doc.id === selectedDoctorId)
    ) {
      return selectedDoctorId;
    }
    return filteredDoctors[0].id;
  }, [filteredDoctors, selectedDoctorId]);

  const selectedDoctor = useMemo(
    () => doctors.find((doc) => doc.id === activeDoctorId) ?? null,
    [doctors, activeDoctorId],
  );

  useEffect(() => {
    if (!activeDoctorId || !selectedDate) {
      return;
    }

    let active = true;
    async function loadSlots() {
      await Promise.resolve();
      if (!active) {
        return;
      }
      setSlotsLoading(true);
      setSlotsError(null);
      try {
        const result = await fetchDoctorSlots(
          activeDoctorId!,
          selectedDate,
          true,
        );
        if (active) {
          setSlotsData(result);
        }
      } catch (err) {
        if (active) {
          setSlotsData(null);
          setSlotsError(
            err instanceof ApiError
              ? err.message
              : "Unable to fetch time slots.",
          );
        }
      } finally {
        if (active) {
          setSlotsLoading(false);
        }
      }
    }

    void loadSlots();
    return () => {
      active = false;
    };
  }, [activeDoctorId, selectedDate]);

  const quickDates = useMemo(() => {
    if (!todayDate) {
      return [];
    }
    return Array.from({ length: 6 }, (_, offset) => {
      const iso = addDaysIso(todayDate, offset);
      return {
        iso,
        label:
          offset === 0
            ? "Today"
            : offset === 1
              ? "Tomorrow"
              : formatDateDisplay(iso).split(",")[0],
      };
    });
  }, [todayDate]);

  function handleSelectClinic(clinicId: number | null) {
    setSelectedClinicId(clinicId);
    setSelectedSlot(null);
  }

  function handleSelectDoctor(doctorId: number) {
    setSelectedDoctorId(doctorId);
    setSelectedSlot(null);
  }

  function handleSelectDate(isoDate: string) {
    setDateOverride(isoDate);
    setSelectedSlot(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    if (!selectedDoctor || !selectedDate || !selectedSlot) {
      setSubmitError("Select a doctor, date, and available time slot first.");
      return;
    }

    const trimmedName = patientName.trim();
    const trimmedPhone = patientPhone.trim();
    const trimmedReason = reasonForVisit.trim();

    if (trimmedName.length < 2) {
      setSubmitError("Patient name must be at least 2 characters.");
      return;
    }
    const digitCount = countPhoneDigits(trimmedPhone);
    if (digitCount < 7 || digitCount > 15) {
      setSubmitError("Phone number must contain between 7 and 15 digits.");
      return;
    }
    if (trimmedReason.length < 3) {
      setSubmitError("Reason for visit must be at least 3 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createBooking({
        doctor_id: selectedDoctor.id,
        appointment_date: selectedDate,
        start_time: selectedSlot.start_time,
        patient_name: trimmedName,
        patient_phone: trimmedPhone,
        reason_for_visit: trimmedReason,
      });

      saveSessionBookingHint({
        booking_reference: created.booking_reference,
        patient_phone: created.patient_phone,
        doctor_name: created.doctor.name,
        appointment_date: created.appointment_date,
        start_time: created.start_time,
      });

      setConfirmedBooking(created);
      setReasonForVisit("");
      const refreshedSlots = await fetchDoctorSlots(
        selectedDoctor.id,
        selectedDate,
        true,
      );
      setSlotsData(refreshedSlots);
      setSelectedSlot(null);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Failed to create booking.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyReference(reference: string) {
    try {
      await navigator.clipboard.writeText(reference);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Clipboard unavailable in non-HTTPS contexts.
    }
  }

  const availableSlotCount =
    slotsData?.slots.filter((slot) => slot.is_available).length ?? 0;

  if (confirmedBooking) {
    return (
      <section className="rounded-lg border border-doom-border-bright bg-doom-armor p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-doom-border pb-4">
          <div>
            <p className="text-xs font-medium text-doom-glow">Confirmed</p>
            <h2 className="mt-0.5 text-xl font-semibold text-doom-text">
              Appointment Booked
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={confirmedBooking.status} />
            <AdminStatusBadge status={confirmedBooking.admin_status} />
          </div>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="rounded-md border border-doom-border bg-doom-obsidian p-4">
            <p className="text-xs text-doom-muted">Booking Reference</p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="font-mono text-2xl font-semibold tracking-wider text-doom-glow">
                {confirmedBooking.booking_reference}
              </span>
              <button
                type="button"
                onClick={() =>
                  handleCopyReference(confirmedBooking.booking_reference)
                }
                className="rounded-md border border-doom-border-bright bg-doom-plate px-3 py-1.5 text-xs font-medium text-doom-text transition-colors hover:border-doom-arc hover:text-doom-glow"
              >
                {copiedRef ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="mt-2.5 text-xs text-doom-muted">
              Use this reference and{" "}
              <span className="font-mono text-doom-text">
                {confirmedBooking.patient_phone}
              </span>{" "}
              to look up, reschedule, or cancel.
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-4 rounded-md border border-doom-border bg-doom-obsidian p-4 text-sm">
            <div>
              <dt className="text-xs text-doom-dim">Clinic</dt>
              <dd className="mt-1 font-medium text-doom-text">
                {confirmedBooking.clinic.name}
              </dd>
              <dd className="text-xs text-doom-muted">
                {confirmedBooking.clinic.location}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-doom-dim">Doctor</dt>
              <dd className="mt-1 font-medium text-doom-text">
                {confirmedBooking.doctor.name}
              </dd>
              <dd className="text-xs text-doom-muted">
                {confirmedBooking.doctor.specialty}
                {confirmedBooking.doctor.room_number
                  ? ` · Room ${confirmedBooking.doctor.room_number}`
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-doom-dim">Date</dt>
              <dd className="mt-1 font-mono text-xs text-doom-text">
                {formatDateDisplay(confirmedBooking.appointment_date)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-doom-dim">Time</dt>
              <dd className="mt-1 font-mono text-xs text-doom-glow">
                {formatTime12h(confirmedBooking.start_time)} –{" "}
                {formatTime12h(confirmedBooking.end_time)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link
            href={`/bookings?reference=${encodeURIComponent(confirmedBooking.booking_reference)}`}
            className="rounded-md bg-doom-cloak px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-doom-arc"
          >
            Manage Booking
          </Link>
          <button
            type="button"
            onClick={() => setConfirmedBooking(null)}
            className="rounded-md border border-doom-border-bright bg-doom-obsidian px-4 py-2 text-xs font-medium text-doom-text transition-colors hover:border-doom-arc"
          >
            Book Another
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-5">
        {/* Step 1: Clinics */}
        <section className="rounded-lg border border-doom-border bg-doom-armor p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-doom-text">
              1. Clinic
            </h2>
            {clinics.length > 0 && (
              <button
                type="button"
                onClick={() => handleSelectClinic(null)}
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                  selectedClinicId === null
                    ? "border-doom-arc bg-doom-plate text-doom-glow"
                    : "border-doom-border bg-doom-obsidian text-doom-muted hover:text-doom-text"
                }`}
              >
                All Clinics
              </button>
            )}
          </div>

          {catalogLoading ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[1, 2].map((item) => (
                <div
                  key={item}
                  className="h-20 animate-pulse rounded-md border border-doom-border bg-doom-obsidian"
                />
              ))}
            </div>
          ) : catalogError ? (
            <div className="mt-4 rounded-md border border-red-900/60 bg-red-950/20 p-3.5 text-sm text-red-300">
              <p>{catalogError}</p>
              <button
                type="button"
                onClick={handleRetryCatalog}
                className="mt-2.5 rounded-md border border-doom-border-bright bg-doom-plate px-3 py-1.5 text-xs font-medium text-doom-text hover:border-doom-arc"
              >
                Retry
              </button>
            </div>
          ) : clinics.length === 0 ? (
            <p className="mt-4 text-sm text-doom-muted">
              No active clinics found. Seed the backend database with{" "}
              <code className="font-mono text-doom-glow">
                python -m scripts.seed
              </code>
              .
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {clinics.map((clinic) => {
                const isSelected = selectedClinicId === clinic.id;
                return (
                  <button
                    key={clinic.id}
                    type="button"
                    onClick={() => handleSelectClinic(clinic.id)}
                    className={`rounded-md border p-3.5 text-left transition-colors ${
                      isSelected
                        ? "border-doom-arc bg-doom-plate"
                        : "border-doom-border bg-doom-obsidian hover:border-doom-border-bright"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-doom-glow">
                        {clinic.code}
                      </span>
                      <span className="text-[11px] text-doom-dim">
                        {clinic.location}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-medium text-doom-text">
                      {clinic.name}
                    </h3>
                    {clinic.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-doom-muted">
                        {clinic.description}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Step 2: Doctors */}
        <section className="rounded-lg border border-doom-border bg-doom-armor p-5">
          <h2 className="text-sm font-semibold text-doom-text">2. Doctor</h2>

          {filteredDoctors.length === 0 ? (
            <p className="mt-3 text-sm text-doom-muted">
              {catalogLoading
                ? "Loading doctors..."
                : "No active doctors available for this selection."}
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {filteredDoctors.map((doctor) => {
                const isSelected = activeDoctorId === doctor.id;
                return (
                  <button
                    key={doctor.id}
                    type="button"
                    onClick={() => handleSelectDoctor(doctor.id)}
                    className={`rounded-md border p-3.5 text-left transition-colors ${
                      isSelected
                        ? "border-doom-arc bg-doom-plate"
                        : "border-doom-border bg-doom-obsidian hover:border-doom-border-bright"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-medium text-doom-text">
                          {doctor.name}
                        </h3>
                        <p className="text-xs text-doom-glow">
                          {doctor.specialty}
                        </p>
                      </div>
                      <span className="rounded border border-doom-border px-1.5 py-0.5 font-mono text-[11px] text-doom-muted">
                        {doctor.slot_duration_minutes}m
                      </span>
                    </div>
                    {doctor.bio && (
                      <p className="mt-2 line-clamp-2 text-xs text-doom-muted">
                        {doctor.bio}
                      </p>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-doom-dim">
                      <span>{doctor.clinic.code}</span>
                      {doctor.room_number && (
                        <span>Room {doctor.room_number}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Step 3: Date & Slots */}
        <section className="rounded-lg border border-doom-border bg-doom-armor p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-doom-text">
              3. Date &amp; Time
            </h2>
            <input
              type="date"
              aria-label="Appointment date"
              min={todayDate || undefined}
              value={selectedDate}
              onChange={(event) => handleSelectDate(event.target.value)}
              className="rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-1.5 font-mono text-xs text-doom-text focus:border-doom-arc focus:outline-none"
            />
          </div>

          {quickDates.length > 0 && (
            <div className="mt-3.5 flex flex-wrap gap-2">
              {quickDates.map((item) => {
                const active = selectedDate === item.iso;
                return (
                  <button
                    key={item.iso}
                    type="button"
                    onClick={() => handleSelectDate(item.iso)}
                    className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                      active
                        ? "border-doom-arc bg-doom-plate text-doom-glow"
                        : "border-doom-border bg-doom-obsidian text-doom-muted hover:text-doom-text"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-4">
            {!activeDoctorId || !selectedDate ? (
              <p className="text-sm text-doom-muted">
                Select a doctor and date to view available slots.
              </p>
            ) : slotsLoading ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div
                    key={idx}
                    className="h-9 animate-pulse rounded-md border border-doom-border bg-doom-obsidian"
                  />
                ))}
              </div>
            ) : slotsError ? (
              <p className="rounded-md border border-red-900/60 bg-red-950/20 p-3 text-xs text-red-300">
                {slotsError}
              </p>
            ) : !slotsData || slotsData.slots.length === 0 ? (
              <p className="rounded-md border border-doom-border bg-doom-obsidian p-3.5 text-sm text-doom-muted">
                No slots available on{" "}
                <span className="font-mono text-doom-text">
                  {formatDateDisplay(selectedDate)}
                </span>
                . Try another weekday.
              </p>
            ) : (
              <>
                <div className="mb-2.5 flex items-center justify-between text-xs text-doom-muted">
                  <span>
                    {availableSlotCount} of {slotsData.slots.length} open
                  </span>
                  <span className="font-mono">
                    {formatDateDisplay(slotsData.date)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {slotsData.slots.map((slot) => {
                    const isSelected =
                      selectedSlot?.start_time === slot.start_time;
                    return (
                      <button
                        key={slot.start_time}
                        type="button"
                        disabled={!slot.is_available}
                        onClick={() => setSelectedSlot(slot)}
                        className={`rounded-md border px-3 py-2 font-mono text-xs transition-colors ${
                          !slot.is_available
                            ? "cursor-not-allowed border-doom-border/50 bg-doom-obsidian/40 text-doom-dim line-through opacity-50"
                            : isSelected
                              ? "border-doom-arc bg-doom-cloak font-semibold text-white"
                              : "border-doom-border-bright bg-doom-obsidian text-doom-text hover:border-doom-arc hover:text-doom-glow"
                        }`}
                      >
                        {formatTime12h(slot.start_time)}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Step 4: Patient Details */}
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-doom-border bg-doom-armor p-5"
        >
          <h2 className="text-sm font-semibold text-doom-text">
            4. Patient Details
          </h2>

          <div className="mt-4 space-y-2 rounded-md border border-doom-border bg-doom-obsidian p-3.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-doom-dim">Clinic</span>
              <span className="text-right text-doom-text">
                {selectedDoctor?.clinic.name ?? "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-doom-dim">Doctor</span>
              <span className="text-right text-doom-text">
                {selectedDoctor?.name ?? "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-doom-dim">Date</span>
              <span className="font-mono text-doom-text">
                {selectedDate ? formatDateDisplay(selectedDate) : "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-doom-dim">Time</span>
              <span className="font-mono text-doom-glow">
                {selectedSlot
                  ? `${formatTime12h(selectedSlot.start_time)} – ${formatTime12h(selectedSlot.end_time)}`
                  : "Select a slot"}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-3.5">
            <label className="block">
              <span className="text-xs text-doom-muted">Full Name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={patientName}
                onChange={(event) => setPatientName(event.target.value)}
                placeholder="Jane Doe"
                className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 text-sm text-doom-text placeholder:text-doom-dim focus:border-doom-arc focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs text-doom-muted">
                Phone Number (7–15 digits)
              </span>
              <input
                type="tel"
                required
                minLength={7}
                maxLength={30}
                value={patientPhone}
                onChange={(event) => setPatientPhone(event.target.value)}
                placeholder="+1-555-0199"
                className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 font-mono text-sm text-doom-text placeholder:text-doom-dim focus:border-doom-arc focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs text-doom-muted">Reason for Visit</span>
              <textarea
                required
                minLength={3}
                maxLength={500}
                rows={3}
                value={reasonForVisit}
                onChange={(event) => setReasonForVisit(event.target.value)}
                placeholder="Symptoms, routine checkup, or follow-up..."
                className="mt-1 w-full rounded-md border border-doom-border-bright bg-doom-obsidian px-3 py-2 text-sm text-doom-text placeholder:text-doom-dim focus:border-doom-arc focus:outline-none"
              />
            </label>
          </div>

          {submitError && (
            <div className="mt-3.5 rounded-md border border-red-900/60 bg-red-950/20 p-3 text-xs text-red-300">
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !selectedSlot || !selectedDoctor}
            className="mt-4 w-full rounded-md bg-doom-cloak px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-doom-arc disabled:cursor-not-allowed disabled:bg-doom-plate disabled:text-doom-dim"
          >
            {submitting ? "Booking..." : "Confirm Appointment"}
          </button>
        </form>
      </aside>
    </div>
  );
}

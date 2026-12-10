export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const [year, month, day] = baseIso.split("-").map(Number);
  const date = new Date(year, (month || 1) - 1, day || 1);
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatTime12h(timeStr: string): string {
  const [hourRaw, minuteRaw] = timeStr.split(":");
  const hour = Number(hourRaw);
  const minute = Number(minuteRaw ?? "0");
  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return timeStr;
  }
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(displayHour).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;
}

export function formatDateDisplay(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) {
    return isoDate;
  }
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function countPhoneDigits(phone: string): number {
  return phone.replace(/\D/g, "").length;
}

export interface SessionBookingHint {
  booking_reference: string;
  patient_phone: string;
  doctor_name: string;
  appointment_date: string;
  start_time: string;
}

const SESSION_BOOKINGS_KEY = "doommed.session.bookings.v1";

export function saveSessionBookingHint(hint: SessionBookingHint): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const existing = loadSessionBookingHints().filter(
      (item) => item.booking_reference !== hint.booking_reference,
    );
    const updated = [hint, ...existing].slice(0, 5);
    window.sessionStorage.setItem(SESSION_BOOKINGS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore sessionStorage restrictions.
  }
}

export function loadSessionBookingHints(): SessionBookingHint[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.sessionStorage.getItem(SESSION_BOOKINGS_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SessionBookingHint[]) : [];
  } catch {
    return [];
  }
}

const STAFF_TOKEN_KEY = "doommed.staff.token.v1";

export function saveStaffToken(token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(STAFF_TOKEN_KEY, token);
  } catch {
    // Ignore sessionStorage restrictions.
  }
}

export function loadStaffToken(): string {
  if (typeof window === "undefined") {
    return "";
  }
  try {
    return window.sessionStorage.getItem(STAFF_TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function clearStaffToken(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(STAFF_TOKEN_KEY);
  } catch {
    // Ignore sessionStorage restrictions.
  }
}

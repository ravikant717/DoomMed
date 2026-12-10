import type {
  AdminBookingStatus,
  BookingCancel,
  BookingCreate,
  BookingPublic,
  BookingReschedule,
  ClinicPublic,
  DoctorSlotsPublic,
  DoctorWithClinicPublic,
  HealthResponse,
  StaffLoginRequest,
  StaffTokenResponse,
  StaffUserPublic,
} from "@/types/hospital";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000"
).replace(/\/+$/, "");

const API_V1 = `${API_BASE_URL}/api/v1`;

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface ValidationDetailItem {
  msg?: string;
  loc?: Array<string | number>;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      detail?: string | ValidationDetailItem[];
    };
    if (typeof body.detail === "string" && body.detail.trim()) {
      return body.detail;
    }
    if (Array.isArray(body.detail) && body.detail.length > 0) {
      return body.detail
        .map((item) => {
          const field = item.loc?.slice(-1)[0];
          const msg = item.msg ?? "Invalid value";
          return field ? `${String(field)}: ${msg}` : msg;
        })
        .join(" | ");
    }
  } catch {
    // Fallback to HTTP status text when body is not JSON.
  }
  return response.statusText || `Request failed (${response.status})`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(
      `Unable to reach clinical backend at ${API_BASE_URL}. Ensure the FastAPI server is running.`,
      0,
    );
  }

  if (!response.ok) {
    throw new ApiError(await parseErrorMessage(response), response.status);
  }

  return (await response.json()) as T;
}

function bearerHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export function checkHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>(`${API_BASE_URL}/health`, {
    cache: "no-store",
  });
}

export function fetchClinics(): Promise<ClinicPublic[]> {
  return requestJson<ClinicPublic[]>(`${API_V1}/clinics`, {
    cache: "no-store",
  });
}

export function fetchClinic(clinicId: number): Promise<ClinicPublic> {
  return requestJson<ClinicPublic>(`${API_V1}/clinics/${clinicId}`, {
    cache: "no-store",
  });
}

export function fetchDoctors(
  clinicId?: number | null,
): Promise<DoctorWithClinicPublic[]> {
  const params = new URLSearchParams();
  if (clinicId != null) {
    params.set("clinic_id", String(clinicId));
  }
  const query = params.toString();
  return requestJson<DoctorWithClinicPublic[]>(
    `${API_V1}/doctors${query ? `?${query}` : ""}`,
    { cache: "no-store" },
  );
}

export function fetchDoctor(doctorId: number): Promise<DoctorWithClinicPublic> {
  return requestJson<DoctorWithClinicPublic>(`${API_V1}/doctors/${doctorId}`, {
    cache: "no-store",
  });
}

export function fetchSlots(options: {
  date: string;
  clinicId?: number | null;
  doctorId?: number | null;
  includeBooked?: boolean;
}): Promise<DoctorSlotsPublic[]> {
  const params = new URLSearchParams({ date: options.date });
  if (options.clinicId != null) {
    params.set("clinic_id", String(options.clinicId));
  }
  if (options.doctorId != null) {
    params.set("doctor_id", String(options.doctorId));
  }
  if (options.includeBooked) {
    params.set("include_booked", "true");
  }
  return requestJson<DoctorSlotsPublic[]>(
    `${API_V1}/slots?${params.toString()}`,
    { cache: "no-store" },
  );
}

export function fetchDoctorSlots(
  doctorId: number,
  date: string,
  includeBooked = true,
): Promise<DoctorSlotsPublic> {
  const params = new URLSearchParams({
    date,
    include_booked: includeBooked ? "true" : "false",
  });
  return requestJson<DoctorSlotsPublic>(
    `${API_V1}/doctors/${doctorId}/slots?${params.toString()}`,
    { cache: "no-store" },
  );
}

export function createBooking(payload: BookingCreate): Promise<BookingPublic> {
  return requestJson<BookingPublic>(`${API_V1}/bookings`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function lookupBooking(
  reference: string,
  phone: string,
): Promise<BookingPublic> {
  const params = new URLSearchParams({
    reference: reference.trim().toUpperCase(),
    phone: phone.trim(),
  });
  return requestJson<BookingPublic>(
    `${API_V1}/bookings/lookup?${params.toString()}`,
    { cache: "no-store" },
  );
}

export function getBookingByReference(
  reference: string,
  phone?: string,
): Promise<BookingPublic> {
  const params = new URLSearchParams();
  if (phone?.trim()) {
    params.set("phone", phone.trim());
  }
  const query = params.toString();
  const ref = encodeURIComponent(reference.trim().toUpperCase());
  return requestJson<BookingPublic>(
    `${API_V1}/bookings/${ref}${query ? `?${query}` : ""}`,
    { cache: "no-store" },
  );
}

export function rescheduleBooking(
  reference: string,
  payload: BookingReschedule,
): Promise<BookingPublic> {
  const ref = encodeURIComponent(reference.trim().toUpperCase());
  return requestJson<BookingPublic>(`${API_V1}/bookings/${ref}/reschedule`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function cancelBooking(
  reference: string,
  payload: BookingCancel,
): Promise<BookingPublic> {
  const ref = encodeURIComponent(reference.trim().toUpperCase());
  return requestJson<BookingPublic>(`${API_V1}/bookings/${ref}/cancel`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function staffLogin(
  payload: StaffLoginRequest,
): Promise<StaffTokenResponse> {
  return requestJson<StaffTokenResponse>(`${API_V1}/auth/login`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentStaff(token: string): Promise<StaffUserPublic> {
  return requestJson<StaffUserPublic>(`${API_V1}/auth/me`, {
    cache: "no-store",
    headers: bearerHeaders(token),
  });
}

export function fetchBookingQueue(
  token: string,
  options?: {
    date?: string;
    clinicId?: number | null;
    doctorId?: number | null;
    includeCancelled?: boolean;
  },
): Promise<BookingPublic[]> {
  const params = new URLSearchParams();
  if (options?.date) {
    params.set("date", options.date);
  }
  if (options?.clinicId != null) {
    params.set("clinic_id", String(options.clinicId));
  }
  if (options?.doctorId != null) {
    params.set("doctor_id", String(options.doctorId));
  }
  if (options?.includeCancelled) {
    params.set("include_cancelled", "true");
  }
  const query = params.toString();
  return requestJson<BookingPublic[]>(
    `${API_V1}/bookings/queue${query ? `?${query}` : ""}`,
    {
      cache: "no-store",
      headers: bearerHeaders(token),
    },
  );
}

export function fetchClinicBookingQueue(
  token: string,
  clinicId: number,
  options?: {
    date?: string;
    includeCancelled?: boolean;
  },
): Promise<BookingPublic[]> {
  const params = new URLSearchParams();
  if (options?.date) {
    params.set("date", options.date);
  }
  if (options?.includeCancelled) {
    params.set("include_cancelled", "true");
  }
  const query = params.toString();
  return requestJson<BookingPublic[]>(
    `${API_V1}/bookings/clinic/${clinicId}${query ? `?${query}` : ""}`,
    {
      cache: "no-store",
      headers: bearerHeaders(token),
    },
  );
}

export function updateBookingAdminStatus(
  token: string,
  reference: string,
  adminStatus: AdminBookingStatus,
): Promise<BookingPublic> {
  const ref = encodeURIComponent(reference.trim().toUpperCase());
  return requestJson<BookingPublic>(`${API_V1}/bookings/${ref}/status`, {
    method: "PATCH",
    headers: bearerHeaders(token),
    body: JSON.stringify({ admin_status: adminStatus }),
  });
}

export function advanceBookingAdminStatus(
  token: string,
  reference: string,
): Promise<BookingPublic> {
  const ref = encodeURIComponent(reference.trim().toUpperCase());
  return requestJson<BookingPublic>(
    `${API_V1}/bookings/${ref}/advance-status`,
    {
      method: "POST",
      headers: bearerHeaders(token),
    },
  );
}

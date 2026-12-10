export type BookingStatus = "confirmed" | "cancelled" | "completed";
export type AdminBookingStatus = "waiting" | "consulting" | "done";

export interface ClinicPublic {
  id: number;
  name: string;
  code: string;
  description: string | null;
  location: string;
  phone: string | null;
}

export interface DoctorPublic {
  id: number;
  clinic_id: number;
  name: string;
  specialty: string;
  bio: string | null;
  room_number: string | null;
  slot_duration_minutes: number;
}

export interface DoctorWithClinicPublic extends DoctorPublic {
  clinic: ClinicPublic;
}

export interface SlotItem {
  start_time: string;
  end_time: string;
  is_available: boolean;
}

export interface DoctorSlotsPublic {
  date: string;
  clinic: ClinicPublic;
  doctor: DoctorPublic;
  slots: SlotItem[];
}

export interface BookingCreate {
  doctor_id: number;
  appointment_date: string;
  start_time: string;
  patient_name: string;
  patient_phone: string;
  reason_for_visit: string;
}

export interface BookingReschedule {
  patient_phone: string;
  appointment_date: string;
  start_time: string;
  doctor_id?: number | null;
}

export interface BookingCancel {
  patient_phone: string;
  cancellation_reason?: string | null;
}

export interface BookingPublic {
  booking_reference: string;
  status: BookingStatus;
  admin_status: AdminBookingStatus;
  appointment_date: string;
  start_time: string;
  end_time: string;
  patient_name: string;
  patient_phone: string;
  reason_for_visit: string;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
  clinic: ClinicPublic;
  doctor: DoctorPublic;
}

export interface BookingAdminStatusUpdate {
  admin_status: AdminBookingStatus;
}

export interface StaffLoginRequest {
  username: string;
  password: string;
}

export interface StaffUserPublic {
  username: string;
  full_name: string;
  role: string;
}

export interface StaffTokenResponse {
  access_token: string;
  token_type: string;
  staff: StaffUserPublic;
}

export interface HealthResponse {
  status: string;
}

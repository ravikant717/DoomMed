import { BookingWizard } from "@/components/BookingWizard";

export default function HomePage() {
  return (
    <div className="space-y-6">
      <div className="border-b border-doom-border pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-doom-text">
          Book an Appointment
        </h1>
        <p className="mt-1 text-sm text-doom-muted">
          Choose a clinic, doctor, and available time slot.
        </p>
      </div>

      <BookingWizard />
    </div>
  );
}

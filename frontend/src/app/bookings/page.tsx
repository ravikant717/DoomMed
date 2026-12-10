import { Suspense } from "react";
import { BookingManager } from "@/components/BookingManager";

export default function BookingsPage() {
  return (
    <div className="space-y-6">
      <div className="border-b border-doom-border pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-doom-text">
          Manage Appointment
        </h1>
        <p className="mt-1 text-sm text-doom-muted">
          Look up your booking by reference and phone number to view,
          reschedule, or cancel.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="rounded-lg border border-doom-border bg-doom-armor p-6 text-sm text-doom-muted">
            Loading booking lookup...
          </div>
        }
      >
        <BookingManager />
      </Suspense>
    </div>
  );
}

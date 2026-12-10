import { StaffConsole } from "@/components/StaffConsole";

export default function StaffPage() {
  return (
    <div className="space-y-6">
      <div className="border-b border-doom-border pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-doom-text">
          Staff Queue
        </h1>
        <p className="mt-1 text-sm text-doom-muted">
          Sign in to manage daily appointments and update patient status.
        </p>
      </div>

      <StaffConsole />
    </div>
  );
}

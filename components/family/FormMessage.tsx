/**
 * Calm saffron message box for form problems (rose stays reserved for safety alerts).
 */
export function FormMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-control border border-warning/30 bg-warning-soft px-4 py-2 text-[18px] font-bold text-warning-ink"
    >
      {message}
    </p>
  );
}

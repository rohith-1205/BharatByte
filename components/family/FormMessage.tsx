/**
 * Calm saffron message box for form problems (rose stays reserved for safety alerts).
 */
export function FormMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-xl border-2 border-[#F28C28]/50 bg-[#F28C28]/15 px-4 py-2 text-[18px] font-bold text-[#7A3E06]"
    >
      {message}
    </p>
  );
}

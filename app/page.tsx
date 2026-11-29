/**
 * BharatByte home page.
 * Displays the BharatByte brand heading in indigo and tagline in teal on a cream background.
 */
export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-cream px-6 py-12 text-center">
      <h1 className="text-4xl font-extrabold tracking-tight text-indigo sm:text-5xl">
        BharatByte
      </h1>
      <p className="mt-4 max-w-2xl text-2xl font-semibold leading-snug text-teal sm:text-3xl">
        Fewer &apos;How do I do this?&apos; calls. More &apos;How are you?&apos;
        calls.
      </p>
    </main>
  );
}

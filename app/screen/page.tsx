/**
 * On-device mobile screen help route (/screen).
 * Loads an image shared from Android's Share menu (?shared=1 via Cache Storage,
 * deleting it right after read) or picked from gallery, restores the active
 * guide saved on the home page, and renders the elder-friendly ScreenHelp view.
 */
"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Camera, ShieldCheck } from "lucide-react";
import { ScreenHelp } from "@/components/ScreenHelp";
import { SectionErrorBoundary } from "@/components/SectionErrorBoundary";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { fetchJson } from "@/lib/net";
import {
  clearActiveGuide,
  loadActiveGuide,
  saveActiveGuide,
} from "@/lib/activeGuide";
import { getGuideById, setFamilyGuides } from "@/lib/guides";
import { getMe } from "@/lib/elderClient";
import {
  loadCachedFamilyGuides,
  syncElderFamilyGuides,
} from "@/lib/elderGuidesCache";
import { MESSAGES } from "@/lib/messages";
import { loadPrefs } from "@/lib/prefs";
import {
  SHARED_SCREENSHOT_CACHE,
  SHARED_SCREENSHOT_KEY,
} from "@/lib/screen/sharedCache";
import type { Guide, Lang } from "@/lib/types";

function ScreenPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isSharedLaunch = searchParams.get("shared") === "1";
  const isDebug = searchParams.get("debug") === "1";

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handledShareRef = useRef(false);

  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [activeGuide, setActiveGuide] = useState<Guide | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [lang, setLang] = useState<Lang>("en");
  const [proofMode, setProofMode] = useState(false);
  const [llmAvailable, setLlmAvailable] = useState(false);
  const [sarvamAvailable, setSarvamAvailable] = useState(false);
  const [paired, setPaired] = useState(false);
  const [contacts, setContacts] = useState<FamilyContactView[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Restore saved active guide (loading cached family guides first so family tasks resolve).
  useEffect(() => {
    const cached = loadCachedFamilyGuides();
    if (cached.length > 0) {
      setFamilyGuides(cached);
    }

    const savedGuide = loadActiveGuide();
    const prefs = loadPrefs();
    setProofMode(Boolean(prefs.proofMode));
    if (savedGuide) {
      const found = getGuideById(savedGuide.guideId) ?? null;
      setActiveGuide(found);
      setStepIndex(savedGuide.stepIndex);
      setLang(savedGuide.lang);
      return;
    }

    setLang(prefs.lang);
  }, []);

  // Keep <html lang> aligned with the current UI language on the client.
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  // Check whether AI screen help, Sarvam voice, and family pairing (plus family guides) are available.
  useEffect(() => {
    let cancelled = false;
    void fetchJson("/api/status", {
      cache: "no-store",
    })
      .then(({ response, body }) => {
        const data = body as { llm?: boolean; sarvam?: boolean } | null;
        if (cancelled || !response?.ok || !data) return;
        setLlmAvailable(Boolean(data.llm));
        setSarvamAvailable(Boolean(data.sarvam));
      })
      .catch(() => {});

    void getMe()
      .then(async (res) => {
        if (cancelled) return;
        setPaired(res.ok);
        setContacts(res.ok ? res.data.contacts ?? [] : []);
        if (!res.ok) return;
        await syncElderFamilyGuides();
        if (cancelled) return;
        const savedGuide = loadActiveGuide();
        if (savedGuide) {
          const found = getGuideById(savedGuide.guideId) ?? null;
          if (found) setActiveGuide(found);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // Load shared image from Cache Storage when opened via /share-target -> /screen?shared=1.
  useEffect(() => {
    if (!isSharedLaunch || handledShareRef.current) return;
    handledShareRef.current = true;

    let cancelled = false;

    async function loadSharedImage() {
      if (typeof caches === "undefined") {
        if (!cancelled) {
          setStatusNote(MESSAGES.screenCacheUnavailable[loadPrefs().lang]);
        }
        return;
      }

      try {
        const cache = await caches.open(SHARED_SCREENSHOT_CACHE);
        const match = await cache.match(SHARED_SCREENSHOT_KEY);
        if (!match) {
          if (!cancelled) {
            setStatusNote(MESSAGES.screenNoSharedWaiting[loadPrefs().lang]);
          }
          return;
        }

        const blob = await match.blob();
        await cache.delete(SHARED_SCREENSHOT_KEY);

        if (!cancelled && blob.size > 0) {
          setStatusNote(null);
          setImageBlob(blob);
        }
      } catch {
        if (!cancelled) {
          setStatusNote(MESSAGES.screenSharedLoadFailed[loadPrefs().lang]);
        }
      }
    }

    void loadSharedImage();

    return () => {
      cancelled = true;
    };
  }, [isSharedLaunch]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setStatusNote(null);
    if (paired) {
      void syncElderFamilyGuides().catch(() => {});
    }
    setImageBlob(file);
  };

  return (
    <main className="min-h-dvh bg-page px-4 py-5 text-ink sm:py-8">
      <div className="mx-auto max-w-xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            aria-label={MESSAGES.screenPageBackAria[lang]}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-primary/20 bg-surface px-4 py-2 text-base font-bold text-primary shadow-soft transition-colors hover:bg-primary-soft"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>BharatByte</span>
          </Link>

          <span className="inline-flex items-center gap-2 rounded-full bg-success/15 px-4 py-2 text-sm font-bold text-success-ink">
            <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.screenPageBadge[lang]}</span>
          </span>
        </header>

        <section className="space-y-4 rounded-control border border-primary/15 bg-surface p-5 shadow-soft">
          <h1 className="font-display text-[28px] leading-tight font-bold text-primary">
            {MESSAGES.screenPageTitle[lang]}
          </h1>
          <p className="text-[20px] leading-relaxed text-muted">
            {MESSAGES.screenPageIntro[lang]}
          </p>
          <p className="text-[17px] leading-relaxed text-muted">
            {MESSAGES.screenOcrEnglishOnlyNotice[lang]}
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="sr-only"
            aria-label={MESSAGES.screenPagePickAria[lang]}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label={MESSAGES.showMyScreenAria[lang]}
            className="flex min-h-[64px] w-full items-center justify-center gap-3 rounded-control bg-primary px-6 py-4 text-[22px] font-bold text-white shadow-soft transition-colors hover:bg-primary-hover active:scale-[0.99]"
          >
            <Camera className="h-7 w-7 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.screenPageTitle[lang]}</span>
          </button>

          {statusNote && (
            <p className="rounded-control bg-page px-4 py-3 text-[20px] font-medium text-primary">
              {statusNote}
            </p>
          )}
        </section>

        {imageBlob && (
          <SectionErrorBoundary lang={lang} sectionLabel="Screen help">
            <ScreenHelp
              imageBlob={imageBlob}
            activeGuide={activeGuide}
            stepIndex={stepIndex}
            lang={lang}
            showDebugWords={isDebug}
            llmAvailable={llmAvailable}
            sarvamAvailable={sarvamAvailable}
            paired={paired}
            proofMode={proofMode}
            contacts={contacts}
            onSelectGuide={(guideId, startStepIndex = 0) => {
              const selected = getGuideById(guideId) ?? null;
              const clamped = selected
                ? Math.max(0, Math.min(startStepIndex, selected.steps.length - 1))
                : 0;
              setActiveGuide(selected);
              setStepIndex(clamped);
              if (selected) {
                saveActiveGuide({
                  guideId: selected.guide_id,
                  stepIndex: clamped,
                  lang,
                });
              }
            }}
            onStepSynced={(newIndex) => {
              setStepIndex(newIndex);
              if (activeGuide) {
                saveActiveGuide({
                  guideId: activeGuide.guide_id,
                  stepIndex: newIndex,
                  lang,
                });
              }
            }}
            onDone={(syncedIndex) => {
              if (!activeGuide) {
                router.push("/");
                return;
              }
              if (syncedIndex + 1 >= activeGuide.steps.length) {
                clearActiveGuide();
                router.push("/");
                return;
              }
              saveActiveGuide({
                guideId: activeGuide.guide_id,
                stepIndex: syncedIndex + 1,
                lang,
              });
              router.push("/?resume=1");
            }}
            onBackToGuide={(syncedIndex) => {
              if (activeGuide) {
                saveActiveGuide({
                  guideId: activeGuide.guide_id,
                  stepIndex: syncedIndex,
                  lang,
                });
                router.push("/?resume=1");
                return;
              }
              router.push("/");
            }}
            onTellWhatYouSee={(syncedIndex) => {
              if (activeGuide) {
                saveActiveGuide({
                  guideId: activeGuide.guide_id,
                  stepIndex: syncedIndex,
                  lang,
                });
              }
              router.push("/?stuck=1");
            }}
            onClose={() => {
              setImageBlob(null);
              // Keep activeGuide saved in localStorage so the elder can resume later.
              setTimeout(() => router.replace("/"), 0);
            }}
            />
          </SectionErrorBoundary>
        )}
      </div>
    </main>
  );
}

export default function ScreenPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-page p-6 text-[22px] font-bold text-primary">
          {MESSAGES.screenPageLoading.en}
        </main>
      }
    >
      <ScreenPageContent />
    </Suspense>
  );
}

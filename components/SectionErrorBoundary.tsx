/**
 * Reusable React ErrorBoundary for Home, Guide, Screen help, and Family dashboard sections.
 * Logs only `error.name` (never user words, transcripts, or props) and displays a calm
 * "Something went wrong — tap to go home" card.
 */
"use client";

import React, { Component, type ReactNode } from "react";
import { Home, Smile } from "lucide-react";
import { MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

interface SectionErrorBoundaryProps {
  children: ReactNode;
  lang?: Lang;
  sectionLabel?: string;
  onReset?: () => void;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
}

export class SectionErrorBoundary extends Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  state: SectionErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): SectionErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    // Log only the error name (never message, stack, transcripts, or user data).
    console.error("[BharatByte] ErrorBoundary:", error?.name || "Error");
  }

  private handleGoHome = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
    if (typeof window !== "undefined") {
      window.location.assign("/");
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = this.props.lang ?? "en";
    return (
      <section
        role="alert"
        aria-label={this.props.sectionLabel ?? "Error recovery"}
        className="mx-auto w-full max-w-md space-y-5 rounded-card border border-primary/20 bg-surface p-6 text-center shadow-soft"
      >
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-white shadow-soft">
          <Smile className="h-9 w-9" aria-hidden="true" />
        </div>
        <p className="text-[22px] leading-snug font-bold text-primary">
          {MESSAGES.somethingWentWrong[lang]}
        </p>
        <button
          type="button"
          onClick={this.handleGoHome}
          aria-label={MESSAGES.backToHomeBtn[lang]}
          className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[20px] font-bold text-white shadow-soft hover:bg-primary-hover"
        >
          <Home className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.backToHomeBtn[lang]}</span>
        </button>
      </section>
    );
  }
}

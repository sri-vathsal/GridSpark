"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";

interface Props {
  children: ReactNode;
  title?: string;
  onExit?: () => void;
  exitLabel?: string;
}

interface State {
  hasError: boolean;
  errorMessage: string | null;
  retryKey: number;
}

export class ChunkErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: null,
    retryKey: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      errorMessage: error?.message ?? "Failed to load this view.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (process.env.NODE_ENV !== "production") {
      console.error("[ChunkErrorBoundary]", error, info.componentStack);
    }
  }

  private handleRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: null,
      retryKey: prev.retryKey + 1,
    }));
  };

  private handleReload = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      const isChunkError =
        this.state.errorMessage?.includes("ChunkLoadError") ||
        this.state.errorMessage?.includes("Loading chunk");

      return (
        <div className="flex min-h-[340px] flex-col items-center justify-center gap-4 rounded-[28px] border border-[#d9ae55]/35 bg-[#06060a]/95 p-8 text-center text-[#fff8e8]">
          <AlertTriangle className="h-8 w-8 text-[#f5d58a]" aria-hidden="true" />
          <div className="space-y-1.5">
            <h3 className="font-display text-2xl italic text-white">
              {this.props.title ?? "Unable to load this section"}
            </h3>
            <p className="mx-auto max-w-md text-xs text-slate-300">
              {isChunkError
                ? "The app updated in the background while this tab was open. Retry loading or refresh the page to get the latest version."
                : "Something interrupted loading this view. Please try again."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {this.props.onExit ? (
              <button
                type="button"
                onClick={this.props.onExit}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#f5d58a]/45 bg-[#f5d58a]/10 px-4 py-2 text-xs font-semibold text-[#fff8e8] hover:bg-[#f5d58a]/20"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#f5d58a]" />
                <span>{this.props.exitLabel ?? "Back"}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#f5d58a] to-[#c8963e] px-5 py-2 text-xs font-bold text-slate-950"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-full border border-white/20 bg-white/5 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              Refresh Page
            </button>
          </div>
        </div>
      );
    }

    return <div key={this.state.retryKey}>{this.props.children}</div>;
  }
}

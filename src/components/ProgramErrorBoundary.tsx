import React from 'react';
import { AlertTriangle, Home, RefreshCw, RotateCcw } from 'lucide-react';

export interface ProgramErrorBoundaryProps {
  programName: string;
  resetKey?: string | number;
  onGoHome?: () => void;
  silent?: boolean;
  children: React.ReactNode;
}

interface ProgramErrorBoundaryState {
  hasError: boolean;
  retryCount: number;
}

export class ProgramErrorBoundary extends React.Component<
  ProgramErrorBoundaryProps,
  ProgramErrorBoundaryState
> {
  state: ProgramErrorBoundaryState = {
    hasError: false,
    retryCount: 0,
  };

  static getDerivedStateFromError(): Partial<ProgramErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ProgramErrorBoundary:${this.props.programName}]`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: ProgramErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, retryCount: 0 });
    }
  }

  private handleRetry = (): void => {
    this.setState((prev) => ({
      hasError: false,
      retryCount: prev.retryCount + 1,
    }));
  };

  private handleGoHome = (): void => {
    this.setState({ hasError: false, retryCount: 0 });
    this.props.onGoHome?.();
  };

  private handleReloadPage = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return <React.Fragment key={this.state.retryCount}>{this.props.children}</React.Fragment>;
    }

    if (this.props.silent) {
      return null;
    }

    const showReloadHint = this.state.retryCount >= 1;

    return (
      <section
        dir="rtl"
        role="alert"
        className="mx-auto my-8 flex min-h-[380px] max-w-xl flex-col items-center justify-center rounded-3xl border border-slate-200/90 bg-white/95 p-8 text-center shadow-lg backdrop-blur-sm"
      >
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/80">
          <AlertTriangle className="h-7 w-7" strokeWidth={2} aria-hidden="true" />
        </div>

        <h2 className="mb-2 text-xl font-extrabold text-slate-900">
          تعذّر عرض {this.props.programName} مؤقتًا
        </h2>

        <p className="mb-6 max-w-md text-sm leading-relaxed text-slate-600">
          حدث عطل غير متوقع داخل هذا القسم فقط، بينما تعمل بقية أقسام المنصة بشكل طبيعي. يمكنك إعادة المحاولة أو الانتقال لقسم آخر دون فقدان بياناتك.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>إعادة المحاولة</span>
          </button>

          {this.props.onGoHome && (
            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>العودة للرئيسية</span>
            </button>
          )}

          {showReloadHint && (
            <button
              type="button"
              onClick={this.handleReloadPage}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-800 transition hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>تحديث الصفحة</span>
            </button>
          )}
        </div>
      </section>
    );
  }
}

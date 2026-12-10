import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected UI state error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    // Keep console telemetry for debugging without crashing into a blank screen
    console.error('[Zawira ErrorBoundary]', error);
  }

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.assign('/app/dashboard');
  };

  handleHardReset = () => {
    try {
      [
        'zawira-demo-state-v2',
        'zawira-operations-state-v1',
        'zawira-trade-score-boost-v1',
        'zawira-supplier-waybills-v1',
        'zawira-vc-tour-completed-v1',
      ].forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
    window.location.assign('/');
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F7F5F0] text-[#18181B] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E7E5DF] rounded-2xl p-7 shadow-lg space-y-4">
          <div className="h-10 w-10 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] flex items-center justify-center">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-lg font-semibold text-[#18181B]">
              Zawira Session Recovery
            </h1>
            <p className="text-xs text-[#57534E] leading-relaxed">
              The interface encountered an unexpected render state. Your demo session can be
              recovered immediately below.
            </p>
          </div>
          {this.state.errorMessage && (
            <p className="rounded-xl bg-[#FAF9F6] border border-[#E7E5DF] px-3 py-2 font-mono text-[11px] text-[#BE123C] break-words">
              {this.state.errorMessage}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRecover}
              className="px-4 py-2 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-medium"
            >
              Return to Dashboard
            </button>
            <button
              type="button"
              onClick={this.handleHardReset}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D6D3CB] bg-white hover:bg-[#F7F5F0] text-[#18181B] text-xs font-medium"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo State
            </button>
          </div>
        </div>
      </div>
    );
  }
}
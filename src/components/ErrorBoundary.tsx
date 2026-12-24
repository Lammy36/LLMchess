import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let message = 'Something went wrong while displaying LLMChess.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed?.error) {
        message = parsed.error.toLowerCase().includes('permission')
          ? 'Your account does not have permission to access that record.'
          : 'A database error occurred. Please try reloading.';
      }
    } catch {
      if (error?.message) {
        message = 'An unexpected error occurred. Please reload to continue.';
      }
    }
    return { hasError: true, message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught UI error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full arena-backdrop text-[#f5f5f4] flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-lg bg-[#262421] border border-[#3a3733] p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
            <div className="w-11 h-11 rounded-md bg-[#4a2625] text-[#f28a86] flex items-center justify-center mx-auto mb-3.5">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-base font-extrabold text-white">Display interrupted</h2>
            <p className="mt-1.5 text-xs text-[#b5b2ac] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full h-10 rounded-md chess-btn-primary text-sm font-bold flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Reload LLMChess
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

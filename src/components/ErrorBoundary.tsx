import {Component, type ErrorInfo, type ReactNode} from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {hasError: false, errorMessage: ''};

  public static getDerivedStateFromError(error: Error): State {
    return {hasError: true, errorMessage: error.message || 'An unexpected error occurred.'};
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-zmc-canvas p-6">
          <div className="w-full max-w-md rounded-xl border border-zmc-line bg-zmc-surface p-6 text-center">
            <h1 className="font-display text-xl font-semibold text-zmc-ink">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-zmc-ink-muted">
              {this.state.errorMessage.slice(0, 220)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center justify-center rounded-lg bg-zmc-orange px-4 py-2 text-sm font-medium text-white hover:bg-zmc-orange-hover cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

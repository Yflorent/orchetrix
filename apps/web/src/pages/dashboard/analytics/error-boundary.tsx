import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: (error: Error, reset: () => void) => ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface State {
  error: Error | null;
}

export class WidgetErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
    if (typeof console !== "undefined") {
      console.error("[WidgetErrorBoundary]", error, info);
    }
  }

  reset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback(this.state.error, this.reset);
      return (
        <div className="flex flex-col items-center justify-center h-full p-4 text-center gap-2">
          <p className="text-sm font-medium text-[var(--color-text-primary)]">
            Widget indisponible
          </p>
          <p className="text-xs text-[var(--color-text-tertiary)]">{this.state.error.message}</p>
          <button
            type="button"
            onClick={this.reset}
            className="text-xs px-3 py-1 rounded-md bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-[var(--color-border)]"
          >
            Réessayer
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

function isZhDocument(): boolean {
  return typeof document !== 'undefined' && document.documentElement.lang.startsWith('zh');
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const isZh = isZhDocument();
      const title = isZh ? '页面渲染出现问题' : 'Something went wrong';
      const unknownError = isZh ? '未知错误' : 'Unknown error';
      const retryLabel = isZh ? '重新加载' : 'Try again';

      return (
        <div className="p-8 text-center" role="alert" data-testid="app-error">
          <h2 className="text-xl font-bold text-red-500 mb-4">{title}</h2>
          <p className="mb-4 text-slate-600">{this.state.error?.message || unknownError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="button button-primary"
          >
            {retryLabel}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

import * as React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useSettings } from '../contexts/SettingsContext';
import { isChunkLoadError, tryRecoverFromChunkError } from '../utils/chunkRecovery';
import { dismissAdminBootSplash } from '../utils/adminBootSplash';

interface Props {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  recovering: boolean;
}

function DefaultErrorFallback({
  error,
  recovering,
  onRefresh,
}: {
  error: Error | null;
  recovering: boolean;
  onRefresh: () => void;
}) {
  const { t } = useSettings();
  const isStaleChunk = isChunkLoadError(error);

  if (recovering) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-6 text-center bg-slate-50 dark:bg-slate-950 gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-slate-300 dark:border-slate-700 border-t-[#e3000f] animate-spin" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Loading latest update...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-[400px] flex flex-col items-center justify-center p-6 text-center bg-slate-50 dark:bg-slate-950">
      <div className="w-16 h-16 bg-red-100 dark:bg-red-950/50 rounded-full flex items-center justify-center mb-4 border border-red-200 dark:border-red-900/50">
        <AlertTriangle className="w-8 h-8 text-red-600 dark:text-red-400" />
      </div>
      <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
        {isStaleChunk
          ? 'A newer version of Tiqsey is available'
          : t('somethingWentWrong', 'Something went wrong')}
      </h2>
      <p className="text-gray-600 dark:text-slate-300 max-w-md mb-6">
        {isStaleChunk
          ? 'The site was recently updated. Refresh to load the latest files.'
          : t('somethingWentWrongDesc', "We're sorry for the inconvenience. The application encountered an unexpected error.")}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-brand text-white rounded-xl font-bold hover:bg-brand/90 transition-all shadow-md active:scale-95 cursor-pointer text-sm"
        >
          <RefreshCw className="w-4 h-4" />
          {t('refreshPage', 'Refresh Page')}
        </button>
        <button
          type="button"
          onClick={() => {
            window.location.href = '/';
          }}
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white rounded-xl font-bold hover:bg-slate-300 dark:hover:bg-slate-700 transition-all shadow-sm active:scale-95 cursor-pointer text-sm"
        >
          {t('returnToHome', 'Return to Home')}
        </button>
      </div>
      {error && !isStaleChunk && (
        <div className="mt-8 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-left overflow-auto max-w-full">
          <p className="text-xs font-mono text-red-600 dark:text-red-400">{error.toString()}</p>
        </div>
      )}
    </div>
  );
}

class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      recovering: false,
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, recovering: false };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    dismissAdminBootSplash(true);
    if (isChunkLoadError(error) && tryRecoverFromChunkError(error)) {
      this.setState({ recovering: true });
    }
  }

  private handleRefresh = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('_v', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <DefaultErrorFallback
          error={this.state.error}
          recovering={this.state.recovering}
          onRefresh={this.handleRefresh}
        />
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

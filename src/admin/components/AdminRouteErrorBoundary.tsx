import React from 'react';
import { isChunkLoadError, tryRecoverFromChunkError } from '../../utils/chunkRecovery';
import { AdminErrorState, AdminPageSkeleton, type AdminSkeletonVariant } from './AdminMotion';

interface AdminRouteErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
  skeletonVariant?: AdminSkeletonVariant;
}

interface AdminRouteErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  recovering: boolean;
  retryCount: number;
}

/**
 * Route-scoped error boundary for the Tiqsey Admin Panel.
 * Keeps the sidebar, top bar, and breadcrumbs intact when a single admin tab
 * fails to load or hits a runtime error, showing a clean Retry card instead
 * of a blank screen or full-shell crash.
 */
export class AdminRouteErrorBoundary extends React.Component<
  AdminRouteErrorBoundaryProps,
  AdminRouteErrorBoundaryState
> {
  constructor(props: AdminRouteErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      recovering: false,
      retryCount: 0,
    };
  }

  public static getDerivedStateFromError(error: Error): Partial<AdminRouteErrorBoundaryState> {
    return { hasError: true, error, recovering: false };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Admin route error:', error, errorInfo);
    if (isChunkLoadError(error) && tryRecoverFromChunkError(error)) {
      this.setState({ recovering: true });
    }
  }

  public componentDidUpdate(prevProps: AdminRouteErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({
        hasError: false,
        error: null,
        recovering: false,
      });
    }
  }

  private handleRetry = () => {
    const { error } = this.state;
    if (isChunkLoadError(error)) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('_v', String(Date.now()));
        window.location.replace(url.toString());
        return;
      } catch {
        window.location.reload();
        return;
      }
    }
    this.setState((prev) => ({
      hasError: false,
      error: null,
      recovering: false,
      retryCount: prev.retryCount + 1,
    }));
  };

  public render() {
    if (this.state.recovering) {
      return <AdminPageSkeleton variant={this.props.skeletonVariant || 'table'} />;
    }

    if (this.state.hasError) {
      const staleChunk = isChunkLoadError(this.state.error);
      return (
        <div className="w-full py-10 px-4 flex items-center justify-center min-h-[50vh]">
          <AdminErrorState
            title={staleChunk ? 'A newer version is ready' : 'Unable to load this section'}
            message={
              staleChunk
                ? 'This admin module was recently updated. Retry to load the latest version cleanly.'
                : this.state.error?.message ||
                  'Something unexpected interrupted this view. You can retry without losing your place in the admin panel.'
            }
            onRetry={this.handleRetry}
            retryLabel={staleChunk ? 'Reload Section' : 'Retry'}
          />
        </div>
      );
    }

    return <React.Fragment key={this.state.retryCount}>{this.props.children}</React.Fragment>;
  }
}

export default AdminRouteErrorBoundary;

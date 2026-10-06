import React, { type ErrorInfo } from 'react';

export class ChunkErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(_error: Error) {
    return { hasError: true };
  }

  componentDidCatch(error: Error, _errorInfo: ErrorInfo) {
    const isChunkLoadError = 
      error?.name === 'ChunkLoadError' || 
      (error?.message && /Failed to fetch dynamically imported module/i.test(error.message)) ||
      (error?.message && /Importing a module script failed/i.test(error.message)) ||
      (error?.message && /Unexpected token/i.test(error.message)) || // sometimes text/html causes syntax error
      (error?.message && /Expected a JavaScript module script/i.test(error.message));

    if (isChunkLoadError) {
      console.warn("Chunk load error detected, forcing page reload to get new assets...");
      // Add a small delay to avoid infinite reload loops if something is fundamentally broken
      setTimeout(() => {
        window.location.reload();
      }, 500);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-surface">
          <div className="flex flex-col items-center gap-4 text-center max-w-md p-6">
            <h2 className="text-xl font-semibold text-text-primary">Updating Application...</h2>
            <p className="text-sm text-text-secondary">
              A new version of the application is available. We are reloading the page to get the latest updates.
            </p>
            <button onClick={() => window.location.reload()} className="px-4 py-2 mt-4 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors">
              Reload Manually
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

import React from 'react';

/**
 * ErrorBoundary - Catch React rendering errors and prevent white-screen crashes
 * Displays error details and recovery information
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { 
      hasError: false, 
      error: null, 
      errorInfo: null,
      errorCount: 0
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Frontend Error Boundary caught:', error, errorInfo);
    this.setState(prevState => ({
      error,
      errorInfo,
      errorCount: prevState.errorCount + 1
    }));
  }

  resetError = () => {
    this.setState({ 
      hasError: false, 
      error: null, 
      errorInfo: null 
    });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center min-h-screen bg-vscode-bg">
          <div className="max-w-2xl w-full mx-4 p-8 rounded-xl border-2 border-red-500 bg-red-500/10 shadow-2xl">
            {/* Header */}
            <div className="mb-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-red-500/20 border border-red-500 flex items-center justify-center">
                  <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <h1 className="text-xl font-bold text-red-300">Frontend Runtime Error</h1>
                  <p className="text-sm text-red-200 mt-1">An unexpected error occurred while rendering the UI</p>
                </div>
              </div>
            </div>

            {/* Error Details */}
            <div className="space-y-4 mb-6">
              {this.state.error && (
                <div className="bg-black/30 rounded-lg p-4 border border-red-500/30">
                  <p className="text-xs text-gray-400 mb-2 font-semibold">Error Message</p>
                  <p className="text-sm font-mono text-red-200 break-words">
                    {this.state.error.toString()}
                  </p>
                </div>
              )}
              
              {this.state.errorInfo?.componentStack && (
                <div className="bg-black/30 rounded-lg p-4 border border-red-500/30 max-h-64 overflow-y-auto">
                  <p className="text-xs text-gray-400 mb-2 font-semibold">Component Stack</p>
                  <pre className="text-xs font-mono text-gray-300 whitespace-pre-wrap break-words">
                    {this.state.errorInfo.componentStack}
                  </pre>
                </div>
              )}

              <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
                <p className="text-xs text-blue-300 font-semibold mb-2">Recovery Steps:</p>
                <ul className="text-sm text-blue-200 space-y-1 list-disc list-inside">
                  <li>Try refreshing the page (F5 or Cmd+R)</li>
                  <li>Clear your browser cache and local storage</li>
                  <li>Check the console for additional details (F12)</li>
                  <li>Ensure the backend server is running on localhost:3000</li>
                </ul>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button
                onClick={this.resetError}
                className="flex-1 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors"
              >
                Try Again
              </button>
              <button
                onClick={() => window.location.href = '/'}
                className="flex-1 px-4 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 text-white font-medium transition-colors"
              >
                Reset App
              </button>
            </div>

            {/* Error Count */}
            {this.state.errorCount > 1 && (
              <p className="text-xs text-gray-500 mt-4 text-center">
                This error has occurred {this.state.errorCount} times. 
                Please check the browser console (F12) for details.
              </p>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

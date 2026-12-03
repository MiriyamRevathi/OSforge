import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected rendering error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#FFFBF5] dark:bg-[#171210] text-[#1F1612] dark:text-[#FFF7ED]">
          <div className="max-w-lg w-full bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold font-display">Workspace Recovery</h2>
            <p className="text-sm text-[#5C473C] dark:text-[#E7D2C3]">
              An error interrupted the active simulator view: {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

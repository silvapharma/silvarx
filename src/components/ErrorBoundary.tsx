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
    return { hasError: true, message: error.message || 'Unexpected error' };
  }

  componentDidCatch(error: Error): void {
    console.error('App ErrorBoundary:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA] p-6">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#DCE3F0] p-6 text-center">
            <h1 className="text-lg font-semibold text-[#0F1C36]">সমস্যা হয়েছে / Something went wrong</h1>
            <p className="mt-2 text-sm text-[#4E5E7A] break-words">{this.state.message.slice(0, 200)}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#0D2B6B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#091F4F] transition-colors"
            >
              পুনরায় লোড করুন / Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

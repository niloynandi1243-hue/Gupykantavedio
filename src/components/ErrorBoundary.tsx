import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'অজানা ত্রুটি হয়েছে।',
    };
  }

  componentDidCatch(error: unknown) {
    console.error('[App ErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-900"
          style={{ fontFamily: '"Noto Sans Bengali", sans-serif' }}
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
            <h1 className="text-lg font-extrabold text-rose-700">
              পেজটি চালু করতে একটু সমস্যা হয়েছে
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              অনুগ্রহ করে পেজটি আবার রিলোড করুন। সমস্যা থাকলে ব্রাউজারের ক্যাশ পরিষ্কার করে চেষ্টা করুন।
            </p>
            {this.state.message && (
              <p className="mt-3 rounded-lg bg-slate-100 p-2 text-xs text-slate-500">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-teal-700 px-5 text-sm font-bold text-white hover:bg-teal-800"
            >
              আবার চালু করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

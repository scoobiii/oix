import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Erro inesperado no módulo.',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="m-6 p-5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-900 space-y-2">
          <div className="font-semibold text-sm">Falha capturada com segurança pelo ErrorBoundary</div>
          <pre className="whitespace-pre-wrap font-mono text-[11px] bg-white p-3 rounded border border-rose-200 overflow-x-auto">
            {this.state.message}
          </pre>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-3 py-1.5 bg-rose-700 text-white rounded font-semibold"
          >
            Tentar novamente
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

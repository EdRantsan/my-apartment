import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface WebGLErrorBoundaryProps {
  children: React.ReactNode;
  onFallbackTo2D?: () => void;
}

interface WebGLErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
  retryKey: number;
}

/**
 * Isolates WebGL / Three.js / GLTF runtime errors so the 3D scene never crashes
 * the entire 2D floorplan application.
 */
export class WebGLErrorBoundary extends React.Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  constructor(props: WebGLErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
      retryKey: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<WebGLErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || 'Ошибка инициализации WebGL',
    };
  }

  componentDidCatch(error: Error) {
    // Keep console diagnostic concise for debugging without crashing the app
    console.error('[WebGLErrorBoundary]', error);
  }

  handleRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: null,
      retryKey: prev.retryKey + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#EFECE4] p-6">
          <div className="max-w-md rounded-2xl border border-[#DFDBD0] bg-[#FCFBF8] p-6 text-center shadow-md">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#FEF3C7] text-[#B45309]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-[#1C1917]">
              3D-рендер временно недоступен
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
              Контекст WebGL был сброшен видеодрайвером или возникла ошибка при загрузке 3D-сцены.
            </p>
            {this.state.errorMessage && (
              <p className="mt-2 rounded-lg bg-[#F4F1EA] px-2.5 py-1.5 font-mono text-[11px] text-[#78716C] break-words">
                {this.state.errorMessage}
              </p>
            )}
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#27272A] px-3.5 py-1.5 text-xs font-medium text-[#FAF8F3] hover:bg-[#3F3F46] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Повторить 3D
              </button>
              {this.props.onFallbackTo2D && (
                <button
                  type="button"
                  onClick={this.props.onFallbackTo2D}
                  className="inline-flex items-center rounded-lg border border-[#D6D3CB] bg-[#F8F6F0] px-3.5 py-1.5 text-xs font-medium text-[#292524] hover:bg-[#EAE6DC] transition-colors cursor-pointer"
                >
                  Вернуться в 2D
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

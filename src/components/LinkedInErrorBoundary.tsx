import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './ui/Button';

interface LinkedInErrorBoundaryProps {
  children: ReactNode;
  onReturnToCV: () => void;
}

interface LinkedInErrorBoundaryState {
  hasError: boolean;
}

export class LinkedInErrorBoundary extends Component<LinkedInErrorBoundaryProps, LinkedInErrorBoundaryState> {
  state: LinkedInErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): LinkedInErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('El Asistente LinkedIn no pudo renderizarse.', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <section className="m-4 border border-red-300 bg-red-50 p-5 text-red-950 md:m-6" role="alert" data-testid="linkedin-render-recovery">
        <h2 className="text-base font-bold">El Asistente LinkedIn no pudo mostrar este workspace.</h2>
        <p className="mt-2 text-sm">El CV y las variantes permanecen separados. Volvé al editor o reintentá abrir el asistente.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={this.props.onReturnToCV}>Volver al Editor</Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => this.setState({ hasError: false })}>Reintentar</Button>
        </div>
      </section>
    );
  }
}

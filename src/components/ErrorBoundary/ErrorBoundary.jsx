import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Portfolio render error:', error, info);
  }

  render() {
    const { error } = this.state;
    if (error) {
      return (
        <div
          style={{
            minHeight: '100vh',
            padding: 32,
            background: '#0a0a0a',
            color: '#f5f5f5',
            fontFamily: 'system-ui, sans-serif',
          }}
        >
          <h1 style={{ fontSize: 20, marginBottom: 12 }}>Sorry, that didn't load</h1>
          <p style={{ color: '#a3a3a3', marginBottom: 20 }}>
            The connection dropped or the site just updated. One reload fixes it.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ minHeight: 48, padding: '0 22px', border: 0, borderRadius: 24, background: '#f5f5f5', color: '#0a0a0a', font: '600 16px system-ui, sans-serif', cursor: 'pointer' }}
          >
            Reload
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

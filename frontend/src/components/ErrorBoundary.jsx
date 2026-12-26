import { Button, Result } from 'antd';
import { Component } from 'react';

/** Shows a friendly page if a screen crashes, instead of a blank window. */
export class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <Result status="error" title="This page had a problem" subTitle="Reload the page to continue."
        extra={<Button type="primary" onClick={() => window.location.reload()}>Reload</Button>} />
    );
  }
}

import { Component } from 'react';
import { Button } from '@/components/ui/button';

export default class DashboardBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="surface space-y-3 p-4" role="alert">
      <p className="font-medium">{this.props.label} konnte nicht angezeigt werden.</p>
      <Button size="sm" variant="outline" onClick={()=>this.setState({failed:false})}>Erneut versuchen</Button>
    </section>;
  }
}

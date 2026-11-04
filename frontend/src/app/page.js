import Navigation from '@/components/Navigation';
import Hero from '@/components/landing/Hero';
import LiveScan from '@/components/landing/LiveScan';
import Capabilities from '@/components/landing/Capabilities';
import { Pipeline, Closing } from '@/components/landing/Pipeline';
import './landing.css';

export default function HomePage() {
  return (
    <>
      <Navigation />
      <main className="lp">
        <Hero />
        <LiveScan />
        <Capabilities />
        <Pipeline />
        <Closing />
      </main>
    </>
  );
}

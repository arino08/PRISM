'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { ArrowRight } from 'lucide-react';
import { gsap, useGSAP, MOTION_OK } from '@/lib/gsap';
import { DEMO_CODE, DEMO_ISSUES } from '@/lib/demo';

const LINES = DEMO_CODE.split('\n');
const byLine = new Map();
DEMO_ISSUES.forEach((i) => byLine.set(i.line, [...(byLine.get(i.line) || []), i]));
const COLOR = { security: 'var(--sp-security)', performance: 'var(--sp-performance)', quality: 'var(--sp-quality)' };
const SEVERITIES = ['critical', 'high', 'moderate', 'low'];

export default function LiveScan() {
  const root = useRef(null);
  const pin = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(`${MOTION_OK} and (min-width: 960px)`, () => {
        const total = LINES.length;
        gsap.set('[data-card]', { autoAlpha: 0, x: 40 });
        gsap.set('[data-count]', { textContent: 0 });

        const tl = gsap.timeline({
          defaults: { ease: 'power2.out' },
          scrollTrigger: { trigger: pin.current, start: 'top top', end: '+=220%', pin: true, scrub: 0.6 },
        });
        tl.to('[data-scanbar]', { top: '100%', duration: total, ease: 'none' }, 0);

        const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
        DEMO_ISSUES.slice()
          .sort((a, b) => a.line - b.line)
          .forEach((issue, i) => {
            const at = issue.line - 0.6;
            counts[issue.severity] += 1;
            const n = counts[issue.severity];
            tl.to(`[data-line="${issue.line}"]`, { '--hl': 1, duration: 0.4 }, at)
              .to(`[data-card="${i}"]`, { autoAlpha: 1, x: 0, duration: 1.2 }, at)
              .set(`[data-count="${issue.severity}"]`, { textContent: n }, at + 0.2);
          });
        tl.to({}, { duration: 2 });
      });

      mm.add(`${MOTION_OK} and (max-width: 959px)`, () => {
        DEMO_ISSUES.forEach((issue) => gsap.set(`[data-line="${issue.line}"]`, { '--hl': 1 }));
        gsap.from('[data-card]', { autoAlpha: 0, y: 30, stagger: 0.08, scrollTrigger: { trigger: '[data-cards]', start: 'top 85%' } });
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        DEMO_ISSUES.forEach((issue) => gsap.set(`[data-line="${issue.line}"]`, { '--hl': 1 }));
      });
    },
    { scope: root }
  );

  const finalCounts = Object.fromEntries(SEVERITIES.map((s) => [s, DEMO_ISSUES.filter((i) => i.severity === s).length]));

  return (
    <section ref={root} className="lp-scan" aria-labelledby="scan-title">
      <div ref={pin} className="lp-scan-pin">
        <header className="lp-section-head">
          <p className="lp-kicker">01 · Live scan</p>
          <h2 id="scan-title">Twenty-one lines. Six problems.</h2>
          <p className="lp-section-lede">
            This is PRISM&apos;s actual output for this Express handler, the free pattern engine with no API key. Scroll to run the scan.
          </p>
        </header>

        <div className="lp-scan-grid">
          <figure className="lp-code" aria-label="Sample Express code being scanned">
            <div className="lp-code-bar">
              <span /> <span /> <span />
              <em>routes/users.js</em>
            </div>
            <pre>
              {LINES.map((line, i) => {
                const n = i + 1;
                const hits = byLine.get(n);
                return (
                  <div key={n} data-line={hits ? n : undefined} className="lp-code-line" style={hits ? { '--c': COLOR[hits[0].type] } : undefined}>
                    <span className="ln">{n}</span>
                    <code>{line || ' '}</code>
                  </div>
                );
              })}
            </pre>
            <div data-scanbar className="lp-scanbar" aria-hidden />
          </figure>

          <div className="lp-scan-side">
            <dl className="lp-sev">
              {SEVERITIES.map((s) => (
                <div key={s} className={`lp-sev-item sev-${s}`}>
                  <dt>{s}</dt>
                  <dd data-count={s}>{finalCounts[s]}</dd>
                </div>
              ))}
            </dl>
            <ol data-cards className="lp-cards">
              {DEMO_ISSUES.slice()
                .sort((a, b) => a.line - b.line)
                .map((issue, i) => (
                  <li key={`${issue.line}-${issue.title}`} data-card={i} className="lp-card" style={{ '--c': COLOR[issue.type] }}>
                    <div className="lp-card-top">
                      <span className="lp-card-type">{issue.type}</span>
                      <span className={`lp-card-sev sev-${issue.severity}`}>{issue.severity}</span>
                      <span className="lp-card-line">L{issue.line}</span>
                    </div>
                    <p className="lp-card-title">{issue.title}</p>
                    <p className="lp-card-fix">{issue.fix}</p>
                  </li>
                ))}
            </ol>
            <Link href="/review" className="lp-inline-link">
              Run it on your own code <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

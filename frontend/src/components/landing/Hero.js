'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { ArrowRight, Github } from 'lucide-react';
import { gsap, useGSAP, SplitText, MOTION_OK } from '@/lib/gsap';
import { DEMO_ISSUES } from '@/lib/demo';

// Exit point on the prism's right face and the three dispersed beams.
const EXIT = { x: 452, y: 262 };
const BEAMS = [
  { type: 'security', color: 'var(--sp-security)', to: { x: 800, y: 92 } },
  { type: 'performance', color: 'var(--sp-performance)', to: { x: 800, y: 262 } },
  { type: 'quality', color: 'var(--sp-quality)', to: { x: 800, y: 432 } },
];
const TOKENS = ['db.query(', '" + req.params.id', 'innerHTML', 'await Item.find', 'catch (e) {}', 'API_KEY =', 'res.send(`', 'var retries'];

const first = (type) => DEMO_ISSUES.find((i) => i.type === type);

export default function Hero() {
  const root = useRef(null);
  const scene = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const split = SplitText.create('[data-hero-title]', { type: 'words,lines', mask: 'lines' });
        const beams = gsap.utils.toArray('[data-beam]');
        const pulses = gsap.utils.toArray('[data-pulse]');

        gsap.utils.toArray('[data-beam], [data-incoming]').forEach((node) => {
          const len = node.getTotalLength();
          gsap.set(node, { strokeDasharray: len, strokeDashoffset: len });
        });

        const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
        tl.from(split.lines, { yPercent: 110, duration: 1.2, stagger: 0.1 })
          .from('[data-hero-fade]', { y: 20, opacity: 0, duration: 1, stagger: 0.07 }, 0.35)
          .from('[data-prism]', { scale: 0.6, rotate: -25, opacity: 0, transformOrigin: '50% 60%', duration: 1.6 }, 0.2)
          .to('[data-incoming]', { strokeDashoffset: 0, duration: 0.9, ease: 'power2.in' }, 0.7)
          .fromTo('[data-flare]', { opacity: 0, scale: 0.2 }, { opacity: 1, scale: 1, duration: 0.5, transformOrigin: '50% 50%' }, 1.5)
          .to(beams, { strokeDashoffset: 0, duration: 1.1, stagger: 0.08, ease: 'power3.out' }, 1.55)
          .from('[data-finding]', { x: -24, opacity: 0, duration: 0.9, stagger: 0.12 }, 2.1);

        // Light keeps travelling: a short bright dash runs along each beam forever.
        pulses.forEach((p, i) => {
          const len = p.getTotalLength();
          gsap.set(p, { strokeDasharray: `60 ${len}`, strokeDashoffset: 60 });
          gsap.to(p, { strokeDashoffset: -len, duration: 2.2, ease: 'none', repeat: -1, delay: 2.4 + i * 0.35 });
        });

        // Code tokens stream into the prism along the incoming beam.
        gsap.utils.toArray('[data-token]').forEach((t, i) => {
          gsap.fromTo(
            t,
            { x: -40, opacity: 0 },
            {
              keyframes: [
                { x: 60, opacity: 1, duration: 0.6, ease: 'none' },
                { x: 230, opacity: 1, duration: 2.0, ease: 'none' },
                { x: 290, opacity: 0, duration: 0.5, ease: 'none' },
              ],
              // Every token shares one period so they stay evenly spaced on the beam.
              repeat: -1,
              repeatDelay: TOKENS.length * 1.1 - 3.1,
              delay: 1.4 + i * 1.1,
            }
          );
        });

        gsap.to('[data-flare]', { opacity: 0.55, scale: 0.85, duration: 1.4, ease: 'sine.inOut', repeat: -1, yoyo: true, delay: 2.2, transformOrigin: '50% 50%' });

        // The prism leans toward the cursor.
        const rot = gsap.quickTo('[data-prism]', 'rotate', { duration: 1.2, ease: 'power3.out' });
        const lift = gsap.quickTo(scene.current, 'y', { duration: 1.2, ease: 'power3.out' });
        const onMove = (e) => {
          const nx = e.clientX / window.innerWidth - 0.5;
          const ny = e.clientY / window.innerHeight - 0.5;
          rot(nx * 8);
          lift(ny * -14);
        };
        window.addEventListener('pointermove', onMove);
        return () => {
          window.removeEventListener('pointermove', onMove);
          split.revert();
        };
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} className="lp-hero" aria-labelledby="hero-title">
      <div className="lp-hero-copy">
        <p data-hero-fade className="lp-eyebrow">
          <span className="lp-eyebrow-dot" /> Code review · Docs · Repository Q&amp;A
        </p>
        <h1 id="hero-title" data-hero-title className="lp-hero-title">
          Your code, <em>refracted.</em>
        </h1>
        <p data-hero-fade className="lp-hero-sub">
          PRISM splits every change into what a senior reviewer would catch: security holes, quality debt and
          performance traps. Then it reviews your pull requests and writes the docs.
        </p>
        <div data-hero-fade className="lp-hero-actions">
          <Link href="/review" className="lp-btn lp-btn-primary">
            Review a snippet <ArrowRight size={16} />
          </Link>
          <Link href="/github" className="lp-btn lp-btn-ghost">
            <Github size={16} /> Scan a repository
          </Link>
        </div>
        <dl data-hero-fade className="lp-hero-facts">
          <div><dt>93</dt><dd>detection rules</dd></div>
          <div><dt>7</dt><dd>languages</dd></div>
          <div><dt>0</dt><dd>keys needed to start</dd></div>
        </dl>
      </div>

      <div className="lp-scene" aria-hidden>
        <svg ref={scene} viewBox="0 0 800 520" className="lp-scene-svg">
          <defs>
            <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.14" />
              <stop offset="0.55" stopColor="#ffffff" stopOpacity="0.03" />
              <stop offset="1" stopColor="#a48bf5" stopOpacity="0.12" />
            </linearGradient>
            <radialGradient id="flare">
              <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
              <stop offset="0.35" stopColor="#fff" stopOpacity="0.25" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <path data-incoming d="M0 262 L 352 262" stroke="#fafafa" strokeWidth="2" fill="none" filter="url(#glow)" />
          {TOKENS.map((t, i) => (
            <text key={t} data-token x="0" y={i % 2 ? 250 : 282} className="lp-token">
              {t}
            </text>
          ))}

          {BEAMS.map((b) => {
            const d = `M${EXIT.x} ${EXIT.y} L ${b.to.x} ${b.to.y}`;
            return (
              <g key={b.type}>
                <path data-beam d={d} stroke={b.color} strokeWidth="2.5" fill="none" filter="url(#glow)" opacity="0.9" />
                <path d={`M${EXIT.x} ${EXIT.y} L ${b.to.x} ${b.to.y - 26} L ${b.to.x} ${b.to.y + 26} Z`} fill={b.color} opacity="0.06" />
                <path data-pulse d={d} stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.85" />
              </g>
            );
          })}

          <g data-prism>
            <path d="M400 128 L 520 352 L 280 352 Z" fill="url(#glass)" stroke="rgba(255,255,255,0.75)" strokeWidth="1.25" strokeLinejoin="round" />
            <path d="M400 128 L 400 352" stroke="rgba(255,255,255,0.12)" />
            <path d="M352 262 L 452 262" stroke="rgba(255,255,255,0.45)" strokeWidth="1.5" />
          </g>
          <circle data-flare cx="352" cy="262" r="38" fill="url(#flare)" />
        </svg>

        <ul className="lp-findings">
          {BEAMS.map((b, i) => {
            const issue = first(b.type);
            return (
              <li key={b.type} data-finding className="lp-finding" style={{ '--c': b.color, top: `${(b.to.y / 520) * 100}%` }}>
                <span className="lp-finding-type">{b.type}</span>
                <span className="lp-finding-title">{issue?.title}</span>
                <span className="lp-finding-line">line {issue?.line}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

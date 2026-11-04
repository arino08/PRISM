'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { ArrowRight, Github } from 'lucide-react';
import { gsap, useGSAP, SplitText, MOTION_OK } from '@/lib/gsap';

const STAGES = [
  { n: '01', title: 'Ingest', body: 'A snippet, a repository tree from the GitHub API, or a pull-request diff from the Action.', color: 'var(--sp-docs)' },
  { n: '02', title: 'Pattern engine', body: '93 language-scoped rules for injection, secrets, XSS, N+1 queries, error handling and more. Free and instant.', color: 'var(--sp-security)' },
  { n: '03', title: 'Contextual review', body: 'Optional GPT-4 pass via LangChain, grounded in code retrieved from Weaviate. Falls back to patterns without a key.', color: 'var(--sp-performance)' },
  { n: '04', title: 'Deliver', body: 'Findings with fixes in the editor, a PR comment, generated docs, or answers in chat.', color: 'var(--sp-quality)' },
];

export function Pipeline() {
  const root = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: '[data-rail]', start: 'top 75%', end: 'bottom 45%', scrub: 0.8 } });
        tl.fromTo('[data-rail-fill]', { scaleX: 0 }, { scaleX: 1, ease: 'none', duration: STAGES.length }, 0);
        gsap.utils.toArray('[data-stage]').forEach((el, i) => {
          tl.fromTo(el, { opacity: 0.25, y: 24 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, i * 0.9);
          tl.fromTo(el.querySelector('[data-node]'), { scale: 0.4 }, { scale: 1, duration: 0.4, ease: 'back.out(3)' }, i * 0.9);
        });
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} className="lp-pipe" aria-labelledby="pipe-title">
      <header className="lp-section-head">
        <p className="lp-kicker">03 · Under the hood</p>
        <h2 id="pipe-title">From raw code to a review in four passes.</h2>
      </header>
      <div data-rail className="lp-rail">
        <div className="lp-rail-track" aria-hidden>
          <div data-rail-fill className="lp-rail-fill" />
        </div>
        <ol className="lp-stages">
          {STAGES.map((s) => (
            <li key={s.n} data-stage className="lp-stage" style={{ '--c': s.color }}>
              <span data-node className="lp-node" aria-hidden />
              <span className="lp-stage-n">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
      <p className="lp-stack">Next.js · Express · LangChain · GPT-4 · Weaviate · Docker · GitHub Actions</p>
    </section>
  );
}

export function Closing() {
  const root = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const split = SplitText.create('[data-close-title]', { type: 'chars,words' });
        const colors = ['var(--sp-security)', 'var(--sp-performance)', 'var(--sp-quality)', 'var(--sp-docs)', '#fafafa'];
        gsap.fromTo(
          split.chars,
          { color: '#3f3f46' },
          {
            color: (i) => colors[i % colors.length],
            stagger: 0.03,
            ease: 'none',
            scrollTrigger: { trigger: root.current, start: 'top 80%', end: 'top 30%', scrub: true },
          }
        );
        return () => split.revert();
      });
    },
    { scope: root }
  );

  return (
    <footer ref={root} className="lp-close">
      <h2 data-close-title className="lp-close-title">Ship code you&apos;d be proud to have reviewed.</h2>
      <div className="lp-hero-actions">
        <Link href="/review" className="lp-btn lp-btn-primary">
          Start a review <ArrowRight size={16} />
        </Link>
        <a href="https://github.com/arino08/PRISM" target="_blank" rel="noreferrer" className="lp-btn lp-btn-ghost">
          <Github size={16} /> Source on GitHub
        </a>
      </div>
      <div className="lp-foot">
        <span>
          Built by <a href="https://aariz.vercel.app" target="_blank" rel="noreferrer">Aariz Sheikh</a>
        </span>
        <span>Your OpenAI key is stored in this browser and sent to the API only with requests that use GPT-4.</span>
      </div>
    </footer>
  );
}

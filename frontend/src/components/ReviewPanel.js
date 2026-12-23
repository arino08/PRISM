'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ShieldCheck, ScanLine } from 'lucide-react';
import { gsap, useGSAP, MOTION_OK } from '@/lib/gsap';
import '@/app/review/review.css';

const SEVERITIES = ['critical', 'high', 'moderate', 'low'];
const TYPES = ['security', 'quality', 'performance'];
const normalize = (s) => (s === 'medium' ? 'moderate' : s);

/**
 * Findings list. `onSelect(issue)` (optional) lets the host jump to the issue's line;
 * `scanned` distinguishes "no findings" from "nothing run yet".
 */
export default function ReviewPanel({ issues = [], isLoading = false, onSelect, activeLine, scanned = issues.length > 0, status }) {
  const root = useRef(null);
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState(() => new Set());

  // Issue ids restart at 0 on every scan, so expansion state must not survive a new result.
  useEffect(() => {
    setOpen(new Set());
    setFilter('all');
  }, [issues]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
    issues.forEach((i) => (c[normalize(i.severity)] = (c[normalize(i.severity)] || 0) + 1));
    return c;
  }, [issues]);
  const typeCounts = useMemo(() => Object.fromEntries(TYPES.map((t) => [t, issues.filter((i) => i.type === t).length])), [issues]);
  const shown = filter === 'all' ? issues : issues.filter((i) => i.type === filter);

  useGSAP(
    () => {
      if (!issues.length) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.from('[data-issue]', { x: 30, opacity: 0, duration: 0.7, stagger: 0.05, ease: 'expo.out' });
        gsap.utils.toArray('[data-sevcount]').forEach((el) => {
          const target = Number(el.dataset.sevcount);
          const o = { v: 0 };
          gsap.to(o, { v: target, duration: 0.9, ease: 'power2.out', onUpdate: () => (el.textContent = Math.round(o.v)) });
        });
      });
    },
    { scope: root, dependencies: [issues], revertOnUpdate: true }
  );

  const toggle = (id) =>
    setOpen((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  return (
    <section ref={root} className="rp" aria-label="Review results" aria-busy={isLoading}>
      <header className="rp-head">
        <div className="rp-sev">
          {SEVERITIES.map((s) => (
            <div key={s} className={`rp-sev-item sev-${s}`}>
              <span className="rp-sev-label">{s}</span>
              <span className="rp-sev-n" data-sevcount={counts[s]}>{counts[s]}</span>
            </div>
          ))}
        </div>
        <div className="rp-filters" role="tablist" aria-label="Filter findings">
          {['all', ...TYPES].map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={filter === t}
              className={`rp-filter ${filter === t ? 'is-active' : ''}`}
              data-type={t}
              onClick={() => setFilter(t)}
            >
              {t}
              <span>{t === 'all' ? issues.length : typeCounts[t]}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="rp-body">
        {isLoading ? (
          <div className="rp-empty">
            <ScanLine className="rp-empty-icon rp-pulse" size={28} />
            <p className="rp-empty-title">Scanning…</p>
            <p>{status || 'Running the analyzers over your code.'}</p>
            <ul className="rp-skeleton" aria-hidden>
              {[0, 1, 2].map((i) => <li key={i} />)}
            </ul>
          </div>
        ) : !scanned ? (
          <div className="rp-empty">
            <ScanLine className="rp-empty-icon" size={28} />
            <p className="rp-empty-title">Ready when you are</p>
            <p>Press <kbd>Analyze</kbd> or <kbd>Ctrl</kbd> + <kbd>Enter</kbd>. Findings appear here and in the editor gutter.</p>
          </div>
        ) : issues.length === 0 ? (
          <div className="rp-empty rp-clean">
            <ShieldCheck className="rp-empty-icon" size={30} />
            <p className="rp-empty-title">No findings</p>
            <p>None of the rules for this language matched. Try the GPT-4 engine for a deeper, contextual pass.</p>
          </div>
        ) : (
          <ol className="rp-list">
            {shown.map((issue) => {
              const sev = normalize(issue.severity);
              const isOpen = open.has(issue.id);
              return (
                <li
                  key={issue.id}
                  data-issue
                  className={`rp-issue type-${issue.type || 'other'} sev-${sev} ${activeLine === issue.line ? 'is-active' : ''}`}
                >
                  <button
                    className="rp-issue-head"
                    aria-expanded={isOpen}
                    onClick={() => {
                      toggle(issue.id);
                      onSelect?.(issue);
                    }}
                  >
                    <span className="rp-issue-meta">
                      <span className="rp-issue-type">{issue.type}</span>
                      <span className="rp-issue-sev">{sev}</span>
                    </span>
                    <span className="rp-issue-title">{issue.title}</span>
                    <span className="rp-issue-line">{issue.line ? `L${issue.line}` : ''}</span>
                    <ChevronDown size={14} className="rp-chevron" />
                  </button>
                  <div className="rp-issue-body" hidden={!isOpen}>
                    {issue.description && <p>{issue.description}</p>}
                    {issue.path ? (
                      <ol className="rp-path" aria-label="How the value gets here">
                        {issue.path.map((step) => (
                          <li key={`${step.line}-${step.role}`} className={`is-${step.role}`}>
                            <span>L{step.line} {step.what}</span>
                            <pre>{step.code}</pre>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      issue.code && <pre className="rp-bad">{issue.code}</pre>
                    )}
                    {issue.fix && (
                      <div className="rp-fix">
                        <span>Fix</span>
                        <p>{issue.fix}</p>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}

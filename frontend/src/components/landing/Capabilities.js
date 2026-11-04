'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { ArrowUpRight, GitPullRequest, MessagesSquare, FileText, Languages } from 'lucide-react';
import { gsap, useGSAP, SplitText, MOTION_OK } from '@/lib/gsap';

const DOC_IN = `async function fetchUser(id) {
  const res = await fetch(\`/api/users/\${id}\`);
  if (!res.ok) throw new Error("User not found");
  return res.json();
}`;

// Real pattern-mode output of /api/generate-docs for DOC_IN.
const DOC_OUT = `/**
 * Fetches data for user
 *
 * @param {string|number} id - Unique identifier for the resource
 * @returns {Promise<Object>} The operation result
 *
 * @example
 * const result = await fetchUser("abc123");
 */`;

const LANGS = ['JavaScript', 'TypeScript', 'Python', 'Go', 'Java', 'Rust', 'PHP'];

function Card({ className = '', icon: Icon, color, title, body, href, cta, children }) {
  const ref = useRef(null);
  // Spotlight border that follows the cursor.
  const onMove = (e) => {
    const b = ref.current.getBoundingClientRect();
    ref.current.style.setProperty('--mx', `${e.clientX - b.left}px`);
    ref.current.style.setProperty('--my', `${e.clientY - b.top}px`);
  };
  return (
    <article ref={ref} data-cap onPointerMove={onMove} className={`lp-cap ${className}`} style={{ '--c': color }}>
      <header>
        <span className="lp-cap-icon"><Icon size={18} /></span>
        <h3>{title}</h3>
        <p>{body}</p>
      </header>
      <div className="lp-cap-demo">{children}</div>
      <Link href={href} className="lp-cap-link">
        {cta} <ArrowUpRight size={14} />
      </Link>
    </article>
  );
}

export default function Capabilities() {
  const root = useRef(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.from('[data-cap]', { y: 60, opacity: 0, duration: 1.2, stagger: 0.1, scrollTrigger: { trigger: '[data-caps]', start: 'top 80%' } });

        // Each demo "types" itself once its card scrolls into view.
        gsap.utils.toArray('[data-type]').forEach((el) => {
          const split = SplitText.create(el, { type: 'chars' });
          gsap.from(split.chars, {
            opacity: 0,
            duration: 0.01,
            stagger: { each: Number(el.dataset.type) || 0.012 },
            ease: 'none',
            scrollTrigger: { trigger: el, start: 'top 85%' },
          });
        });

        // Code blocks reveal line by line (SplitText would collapse <pre> newlines).
        gsap.utils.toArray('pre:has([data-tl])').forEach((pre) => {
          gsap.from(pre.querySelectorAll('[data-tl]'), {
            clipPath: 'inset(0 100% 0 0)',
            duration: 0.5,
            stagger: 0.12,
            ease: 'power2.out',
            scrollTrigger: { trigger: pre, start: 'top 85%' },
          });
        });

        gsap.from('[data-lang]', {
          y: 16,
          opacity: 0,
          stagger: 0.06,
          duration: 0.8,
          scrollTrigger: { trigger: '[data-langs]', start: 'top 85%' },
        });
        gsap.from('[data-pr-line]', { scaleX: 0, transformOrigin: 'left', stagger: 0.12, duration: 0.9, scrollTrigger: { trigger: '[data-pr]', start: 'top 85%' } });
      });
    },
    { scope: root }
  );

  return (
    <section ref={root} className="lp-caps" aria-labelledby="caps-title">
      <header className="lp-section-head">
        <p className="lp-kicker">02 · One engine, four ways in</p>
        <h2 id="caps-title">Wherever the code is, PRISM reads it.</h2>
      </header>

      <div data-caps className="lp-caps-grid">
        <Card
          className="lp-cap-wide"
          icon={GitPullRequest}
          color="var(--sp-security)"
          title="Reviews every pull request"
          body="Drop one workflow file into a repo. On every PR, a GitHub Action runs PRISM and posts the findings as a review comment."
          href="/github"
          cta="Scan a repository"
        >
          <div data-pr className="lp-pr">
            <div className="lp-pr-head">
              <span className="lp-pr-avatar">P</span>
              <strong>prism-review</strong> <span>commented</span>
              <span className="lp-chat-note">Example comment</span>
            </div>
            <div className="lp-pr-body">
              <p><b>2 critical</b> · 2 high · 2 low in <code>routes/users.js</code></p>
              <div data-pr-line className="lp-pr-row" style={{ '--c': 'var(--sp-security)' }}>SQL Injection (Concatenated Query) · <code>routes/users.js:6</code></div>
              <div data-pr-line className="lp-pr-row" style={{ '--c': 'var(--sp-performance)' }}>N+1 Query Detected · <code>routes/users.js:13</code></div>
              <div data-pr-line className="lp-pr-row" style={{ '--c': 'var(--sp-quality)' }}>Empty Catch Block · <code>routes/users.js:17</code></div>
            </div>
            <pre className="lp-yaml">
              {['on:', '  pull_request:', '    types: [opened, synchronize]'].map((l) => (
                <span key={l} data-tl className="lp-tl">{l}</span>
              ))}
            </pre>
          </div>
        </Card>

        <Card
          icon={MessagesSquare}
          color="var(--sp-chat)"
          title="Ask your codebase"
          body="Repositories are chunked into a Weaviate index, so answers cite the files they came from. Uses your own OpenAI key."
          href="/chat"
          cta="Open chat"
        >
          <div className="lp-chat">
            <p className="lp-chat-q">Where do we verify session tokens?</p>
            <p className="lp-chat-a" data-type="0.014">
              In <code>middleware/auth.js</code>, where <code>requireSession()</code> checks the JWT signature before any route under <code>/api</code> runs.
            </p>
            <span className="lp-chat-note">Illustrative answer</span>
          </div>
        </Card>

        <Card
          icon={FileText}
          color="var(--sp-docs)"
          title="Writes the docs"
          body="JSDoc and a README section from your code: a pattern engine for free, or GPT-4 when you add a key."
          href="/docs"
          cta="Generate docs"
        >
          <div className="lp-docs">
            <pre className="lp-docs-in">{DOC_IN}</pre>
            <pre className="lp-docs-out">
              {DOC_OUT.split('\n').map((l, i) => (
                <span key={i} data-tl className="lp-tl">{l || ' '}</span>
              ))}
            </pre>
          </div>
        </Card>

        <Card
          className="lp-cap-wide"
          icon={Languages}
          color="var(--sp-quality)"
          title="Seven languages, two engines"
          body="Deterministic rules catch the known patterns instantly and cost nothing. Switch to the GPT-4 engine for context-aware review of the logic around them."
          href="/review"
          cta="Try the review"
        >
          <ul data-langs className="lp-langs">
            {LANGS.map((l) => (
              <li key={l} data-lang>{l}</li>
            ))}
          </ul>
          <div className="lp-engines">
            <div><b>Pattern</b><span>93 rules · free · instant</span></div>
            <div><b>GPT-4</b><span>LangChain · bring your key</span></div>
          </div>
        </Card>
      </div>
    </section>
  );
}

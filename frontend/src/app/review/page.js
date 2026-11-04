'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Play, Sparkles, Cpu, AlertCircle, Settings, Wand2 } from 'lucide-react';
import Navigation from '@/components/Navigation';
import ReviewPanel from '@/components/ReviewPanel';
import { useSettings } from '@/context/SettingsContext';
import { apiPost, useServer } from '@/lib/server';
import { SAMPLES, LANGUAGES, detectLanguage } from '@/lib/samples';
import { gsap, useGSAP, MOTION_OK } from '@/lib/gsap';
import './review.css';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => <div className="rv-editor-loading">Loading editor…</div>,
});

const SEV_CLASS = { critical: 'critical', high: 'high', moderate: 'moderate', medium: 'moderate', low: 'low' };

function definePrismTheme(monaco) {
  monaco.editor.defineTheme('prism', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '52525b', fontStyle: 'italic' },
      { token: 'string', foreground: '7bd389' },
      { token: 'keyword', foreground: 'a48bf5' },
      { token: 'number', foreground: 'f4b860' },
    ],
    colors: {
      'editor.background': '#0d0d10',
      'editor.lineHighlightBackground': '#ffffff08',
      'editorLineNumber.foreground': '#3f3f46',
      'editorLineNumber.activeForeground': '#a1a1aa',
      'editorGutter.background': '#0d0d10',
      'editor.selectionBackground': '#a48bf540',
    },
  });
}

export default function ReviewPage() {
  const [code, setCode] = useState(SAMPLES.javascript);
  const [language, setLanguage] = useState('javascript');
  const [pinnedLanguage, setPinnedLanguage] = useState(false);
  const [issues, setIssues] = useState([]);
  const [scanned, setScanned] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState('pattern');
  const [activeLine, setActiveLine] = useState(null);
  const { openaiKey } = useSettings();
  const server = useServer();

  const root = useRef(null);
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const decorations = useRef(null);

  // Follow the code's language unless the user picked one explicitly.
  useEffect(() => {
    if (pinnedLanguage) return;
    const detected = detectLanguage(code);
    if (detected && detected !== language) setLanguage(detected);
  }, [code, pinnedLanguage, language]);

  // Mirror findings into the editor: tinted lines plus a gutter marker per severity.
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !monacoRef.current) return;
    const Range = monacoRef.current.Range;
    const items = issues
      .filter((i) => i.line > 0)
      .map((i) => ({
        range: new Range(i.line, 1, i.line, 1),
        options: {
          isWholeLine: true,
          className: `rv-line rv-line-${SEV_CLASS[i.severity] || 'low'}`,
          glyphMarginClassName: `rv-glyph rv-glyph-${SEV_CLASS[i.severity] || 'low'}`,
          glyphMarginHoverMessage: { value: `**${i.title}**  \n${i.description || ''}` },
          overviewRuler: { color: { critical: '#ef6461', high: '#f4b860', moderate: '#e5d36b', low: '#5ec4e6' }[SEV_CLASS[i.severity]] || '#5ec4e6', position: 4 },
        },
      }));
    decorations.current?.clear();
    decorations.current = editor.createDecorationsCollection(items);
  }, [issues]);

  const handleAnalyze = useCallback(async () => {
    if (isAnalyzing) return;
    setError(null);
    if (mode === 'llm' && !openaiKey) {
      setError('The GPT-4 engine needs an OpenAI key. Add one in Settings, or use the free pattern engine.');
      return;
    }
    setIsAnalyzing(true);
    try {
      const data = await apiPost('/api/analyze', { code, language, mode, openaiKey: mode === 'llm' ? openaiKey : undefined });
      setIssues(data.issues || []);
      setScanned(true);
      setActiveLine(null);
    } catch (err) {
      setError(err.message || 'Analysis failed. Try again.');
    } finally {
      setIsAnalyzing(false);
    }
  }, [code, language, mode, openaiKey, isAnalyzing]);

  // Ctrl/Cmd + Enter runs the scan from anywhere, including inside the editor.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleAnalyze();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleAnalyze]);

  const selectIssue = (issue) => {
    if (!issue.line || !editorRef.current) return;
    setActiveLine(issue.line);
    editorRef.current.revealLineInCenter(issue.line);
    editorRef.current.setSelection(new monacoRef.current.Range(issue.line, 1, issue.line, 1));
    editorRef.current.focus();
  };

  const loadSample = (lang) => {
    setPinnedLanguage(false);
    setCode(SAMPLES[lang]);
    setLanguage(lang);
    setIssues([]);
    setScanned(false);
    setError(null);
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.from('[data-rv-fade]', { y: 24, opacity: 0, duration: 1, stagger: 0.06 });
      });
    },
    { scope: root }
  );

  useGSAP(
    () => {
      if (!isAnalyzing) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.fromTo('[data-scan]', { yPercent: -10, opacity: 0 }, { yPercent: 1000, opacity: 1, duration: 1.6, ease: 'sine.inOut', repeat: -1 });
      });
    },
    { scope: root, dependencies: [isAnalyzing], revertOnUpdate: true }
  );

  const waking = isAnalyzing && server.status === 'waking';

  return (
    <>
      <Navigation />
      <main ref={root} className="rv">
        <header className="rv-head">
          <div data-rv-fade>
            <p className="rv-kicker">Review</p>
            <h1>Scan a snippet</h1>
            <p className="rv-sub">Paste code in any of seven languages. PRISM detects the language and marks each finding in the editor.</p>
          </div>
          <div data-rv-fade className="rv-actions">
            <label className="rv-select">
              <span className="sr-only">Language</span>
              <select
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  setPinnedLanguage(true);
                }}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>{l.label}</option>
                ))}
              </select>
              {!pinnedLanguage && <span className="rv-auto">auto</span>}
            </label>
            <button className="rv-analyze" onClick={handleAnalyze} disabled={isAnalyzing}>
              <Play size={15} />
              {isAnalyzing ? (waking ? 'Waking engine…' : 'Scanning…') : 'Analyze'}
              <kbd>⌘↵</kbd>
            </button>
          </div>
        </header>

        <div data-rv-fade className="rv-toolbar">
          <div className="rv-modes" role="radiogroup" aria-label="Analysis engine">
            <button role="radio" aria-checked={mode === 'pattern'} className={mode === 'pattern' ? 'is-active' : ''} onClick={() => setMode('pattern')}>
              <Cpu size={14} /> Pattern <span className="rv-badge free">free</span>
            </button>
            <button role="radio" aria-checked={mode === 'llm'} className={mode === 'llm' ? 'is-active' : ''} onClick={() => setMode('llm')}>
              <Sparkles size={14} /> GPT-4 <span className="rv-badge ai">your key</span>
            </button>
          </div>
          <div className="rv-samples">
            <Wand2 size={14} />
            <span>Samples</span>
            {Object.keys(SAMPLES).map((l) => (
              <button key={l} onClick={() => loadSample(l)}>{LANGUAGES.find((x) => x.id === l).label}</button>
            ))}
          </div>
        </div>

        {(error || (mode === 'llm' && !openaiKey)) && (
          <div className="rv-alert" role="alert">
            <AlertCircle size={15} />
            <span>{error || 'The GPT-4 engine needs your OpenAI key.'}</span>
            {(mode === 'llm' && !openaiKey) && (
              <Link href="/settings"><Settings size={13} /> Add key</Link>
            )}
          </div>
        )}

        <div data-rv-fade className="rv-layout">
          <div className={`rv-editor ${isAnalyzing ? 'is-scanning' : ''}`}>
            <MonacoEditor
              height="100%"
              language={language}
              value={code}
              onChange={(v) => setCode(v || '')}
              theme="prism"
              beforeMount={definePrismTheme}
              onMount={(editor, monaco) => {
                editorRef.current = editor;
                monacoRef.current = monaco;
              }}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: 'JetBrains Mono, ui-monospace, monospace',
                lineHeight: 21,
                padding: { top: 16, bottom: 16 },
                scrollBeyondLastLine: false,
                wordWrap: 'on',
                glyphMargin: true,
                renderLineHighlight: 'line',
                occurrencesHighlight: 'off',
                selectionHighlight: false,
                smoothScrolling: true,
                cursorBlinking: 'smooth',
              }}
            />
            <div data-scan className="rv-scanline" aria-hidden />
          </div>

          <ReviewPanel
            issues={issues}
            isLoading={isAnalyzing}
            scanned={scanned}
            onSelect={selectIssue}
            activeLine={activeLine}
            status={waking ? 'The analysis server sleeps on a free instance and takes about 20 seconds to wake. Hang tight.' : undefined}
          />
        </div>
      </main>
    </>
  );
}

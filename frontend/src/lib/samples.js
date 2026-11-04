import { DEMO_CODE } from './demo';

/** One vulnerable sample per language so the review page always has something real to scan. */
export const SAMPLES = {
  javascript: DEMO_CODE,
  python: `import os
import sqlite3

SECRET_KEY = "dev-4f8a9c2e7b"

def search(conn, term):
    cur = conn.cursor()
    cur.execute(f"SELECT * FROM posts WHERE title LIKE '%{term}%'")
    return cur.fetchall()

def backup(path):
    os.system("tar -czf backup.tgz " + path)

def load(data):
    try:
        return eval(data)
    except:
        pass
`,
  go: `package main

import (
\t"database/sql"
\t"net/http"
)

func user(db *sql.DB, w http.ResponseWriter, r *http.Request) {
\tid := r.URL.Query().Get("id")
\trows, _ := db.Query("SELECT * FROM users WHERE id = " + id)
\tdefer rows.Close()
}
`,
};

export const LANGUAGES = [
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'java', label: 'Java' },
  { id: 'rust', label: 'Rust' },
  { id: 'php', label: 'PHP' },
];

const SIGNALS = [
  ['php', [/<\?php/, /\$\w+\s*=/, /->\w+\(/, /\becho\b/]],
  ['go', [/^package \w+/m, /\bfunc\s+(\(\w+ \*?\w+\)\s*)?\w+\(/, /:=/, /\bfmt\./]],
  ['rust', [/\bfn\s+\w+\s*[(<]/, /\blet\s+mut\b/, /\bimpl\b/, /->\s*Result</, /\bunwrap\(\)/]],
  ['java', [/\bpublic\s+(static\s+)?(class|void|final)\b/, /\bSystem\.out\./, /\bimport\s+java\./, /@Override/]],
  ['python', [/^\s*def \w+\(.*\):/m, /^\s*import \w+$/m, /^\s*from \w+ import/m, /:\s*$/m, /\bself\b/, /\bprint\(/]],
  ['typescript', [/:\s*(string|number|boolean|any|void)\b/, /\binterface\s+\w+/, /\btype\s+\w+\s*=/, /<\w+>\(/, /\bas\s+const\b/]],
  ['javascript', [/\b(const|let|var)\s+\w+\s*=/, /=>/, /\bfunction\b/, /\brequire\(/, /\bimport .* from ['"]/, /console\.log/]],
];

/** Cheap heuristic detection; returns null when nothing stands out. */
export function detectLanguage(code) {
  let best = null;
  let bestScore = 0;
  for (const [lang, patterns] of SIGNALS) {
    const score = patterns.reduce((n, p) => n + (p.test(code) ? 1 : 0), 0);
    // TypeScript is a superset; prefer it only when TS-specific syntax is present.
    const adjusted = lang === 'typescript' && score > 0 ? score + 1 : score;
    if (adjusted > bestScore) {
      best = lang;
      bestScore = adjusted;
    }
  }
  return bestScore >= 2 ? best : null;
}

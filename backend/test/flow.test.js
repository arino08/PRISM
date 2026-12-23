const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { analyzeFlow } = require('../src/services/analyzers/flowAnalyzer');
const { analyzeCode } = require('../src/services/analyzers/securityAnalyzer');
const cases = require('./cases');

const TITLES = { sql: 'SQL Injection', command: 'Command Injection', code: 'Code Injection', path: 'Path Traversal', url: 'Server-Side Request Forgery', html: 'Cross-Site Scripting', redirect: 'Open Redirect' };

for (const [verdict, kind, name, code] of cases) {
  test(`${kind}: ${name} is ${verdict}`, () => {
    const titles = analyzeFlow(code).map(finding => finding.title);
    assert.deepStrictEqual(titles, verdict === 'bad' ? [TITLES[kind]] : []);
  });
}

test('a finding carries its path, from the source to the sink', () => {
  const code = `const { exec } = require('child_process');
function clone(url) {
  exec('git clone ' + url);
}
app.post('/clone', (req, res) => {
  const repo = req.body.repo;
  clone(repo);
});`;
  const [finding] = analyzeFlow(code);
  assert.deepStrictEqual(finding.path.map(s => [s.role, s.line]), [['source', 6], ['step', 7], ['step', 2], ['sink', 3]]);
  assert.strictEqual(finding.path[0].what, 'req.body.repo');
});

test('text that is not JavaScript is left to the patterns', async () => {
  assert.strictEqual(analyzeFlow('interface A { b: string }'), null);
  const found = await analyzeCode('os.system("ls " + name)', 'python');
  assert.ok(found.some(finding => finding.title.includes('Command Injection')));
});

test('where a value can be followed, a pattern match alone is only a note', async () => {
  const found = await analyzeCode('const TABLE = "t";\ndb.query(`SELECT * FROM ${TABLE}`);', 'javascript');
  assert.ok(found.every(finding => finding.severity === 'low'), JSON.stringify(found));
});

test('loops, recursion and unusual syntax end', () => {
  const code = 'function f(a) { while (a) { a = f(a + 1); } return f(a); }\nclass A { #x = 1; static { f(2); } get y() { return this.#x; } }\nlabel: for (const [a, { b = 1 }] of []) { switch (a) { case 1: break label; default: b?.c?.(); } }\nexport default async function* g({ a } = {}, ...rest) { try { yield* rest; } catch { return; } finally { a; } }';
  assert.deepStrictEqual(analyzeFlow(code), []);
});

test('functions that all call each other do not hang it', () => {
  const names = [...'abcdefghij'];
  const code = names.map(n => `function ${n}(x) { ${names.map(m => `if (x) ${m}(x);`).join(' ')} }`).join('\n');
  const started = Date.now();
  analyzeFlow(code);
  assert.ok(Date.now() - started < 3000, `${Date.now() - started} ms`);
});

test('PRISM has no hole of these kinds in its own server', () => {
  const root = path.join(__dirname, '../src');
  const files = fs.readdirSync(root, { recursive: true }).filter(file => file.endsWith('.js'));
  assert.ok(files.length > 8);
  for (const file of files) {
    const found = analyzeFlow(fs.readFileSync(path.join(root, file), 'utf8'));
    assert.notStrictEqual(found, null, `${file} does not parse`);
    assert.deepStrictEqual(found.map(f => `${file}:${f.line} ${f.title}`), []);
  }
});

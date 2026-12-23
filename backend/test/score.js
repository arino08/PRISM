/** Precision and recall on test/cases.js: the patterns alone, and with values followed. Run: npm run score */
const cases = require('./cases');
const { analyzeCode, matchPatterns } = require('../src/services/analyzers/securityAnalyzer');
const KIND = { sql: /SQL/, command: /Command/, code: /Code (Injection|Execution)|eval/i, path: /Path/, url: /Request Forgery|SSRF/, html: /XSS|Scripting/, redirect: /Redirect/ };

async function score(name, analyze) {
  let hit = 0, missed = 0, wrong = 0, right = 0;
  for (const [verdict, kind, , code] of cases) {
    const flagged = (await analyze(code, 'javascript')).some(f => f.severity !== 'low' && KIND[kind].test(f.title));
    if (verdict === 'bad') flagged ? hit++ : missed++; else flagged ? wrong++ : right++;
  }
  console.log(`${name.padEnd(18)} found ${hit} of ${hit + missed} holes, ${wrong} false alarms on ${wrong + right} safe ones`);
}
(async () => { await score('patterns alone', matchPatterns); await score('values followed', analyzeCode); })();

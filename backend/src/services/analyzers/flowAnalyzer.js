/**
 * Follows values from outside (a request, the URL, the caller of an exported function) through
 * assignments, calls and strings to the places where they do damage: a query, a shell, a page, a
 * path, an address. Reports the whole path, not just the last line.
 *
 * It runs the syntax tree abstractly: every expression evaluates to what is known about its value,
 * branches are joined, and functions defined in the file are entered with the arguments they are
 * called with. It sees one JavaScript file at a time, and stops entering calls after MAX_WORK steps,
 * so a very tangled file is followed less far rather than for ever. Its only dependency is acorn, so it also runs
 * in a browser.
 */
const acorn = require('acorn');

const RULES = {
  sql: {
    title: 'SQL Injection', severity: 'critical', category: 'injection',
    description: 'Part of this query is text from outside, so the sender can change what the query does.',
    fix: 'Pass the value as a parameter: db.query("... WHERE id = $1", [id]).',
  },
  command: {
    title: 'Command Injection', severity: 'critical', category: 'injection',
    description: 'A shell reads this text, so a value from outside can add commands of its own.',
    fix: 'Use execFile(program, [args]), which starts the program without a shell, and check the value first.',
  },
  code: {
    title: 'Code Injection', severity: 'critical', category: 'injection',
    description: 'A value from outside is run as code.',
    fix: 'Do not run text as code. Look the value up in a table of allowed operations.',
  },
  path: {
    title: 'Path Traversal', severity: 'high', category: 'path',
    description: 'A value from outside picks the file, so "../" can reach files it should not.',
    fix: 'Resolve the path, then refuse it unless it starts with the folder you serve.',
  },
  url: {
    title: 'Server-Side Request Forgery', severity: 'high', category: 'network',
    description: 'A value from outside picks the server this code talks to, internal ones included.',
    fix: 'Keep the host fixed, or check it against a list of allowed hosts.',
  },
  html: {
    title: 'Cross-Site Scripting', severity: 'high', category: 'xss',
    description: 'A value from outside becomes part of the page as markup, so it can carry a script.',
    fix: 'Write it with textContent, or escape it for HTML first.',
  },
  redirect: {
    title: 'Open Redirect', severity: 'moderate', category: 'network',
    description: 'A value from outside picks where the visitor is sent.',
    fix: 'Redirect to paths on your own site only.',
  },
};
const LOWER = { critical: 'high', high: 'moderate', moderate: 'low' };

const REQUEST_PARTS = new Set(['body', 'query', 'params', 'headers', 'cookies', 'url', 'originalUrl', 'path', 'hostname', 'files', 'file']);
const REQUEST_READS = new Set(['json', 'text', 'formData', 'param', 'get', 'header']);
const LOCATION_PARTS = new Set(['search', 'hash', 'href']);
/** Calls whose result can no longer carry an attack, or only some kinds. */
const CLEANS = {
  Number: 'all', parseInt: 'all', parseFloat: 'all', Boolean: 'all', BigInt: 'all', isNaN: 'all',
  encodeURIComponent: ['url', 'html', 'path', 'redirect'], basename: ['path'],
  escapeHtml: ['html'], escapeHTML: ['html'], sanitizeHtml: ['html'], sanitize: ['html'],
  escapeId: ['sql'], escapeLiteral: ['sql'], escapeIdentifier: ['sql'],
  createHash: 'all', test: 'all', includes: 'all', startsWith: 'all', endsWith: 'all', indexOf: 'all', has: 'all',
};
/** Functions that hand back their arguments in another form. */
const PASSES = new Set(['String', 'JSON.parse', 'JSON.stringify', 'path.join', 'path.resolve', 'path.normalize', 'decodeURIComponent', 'decodeURI', 'encodeURI', 'Object.assign', 'Object.values', 'Object.keys', 'Object.entries', 'Buffer.from', 'Array.from', 'util.format', 'url.parse', 'querystring.parse', 'structuredClone']);
const PASSES_NEW = new Set(['URL', 'URLSearchParams', 'String', 'Array', 'Set', 'Map']);
const ITERATES = new Set(['map', 'forEach', 'filter', 'find', 'some', 'every', 'flatMap', 'then', 'reduce']);
const VERBS = new Set(['get', 'post', 'put', 'patch', 'delete', 'all', 'use']);
const SQL_CALLS = new Set(['query', 'execute', 'raw', 'unsafe', '$queryRawUnsafe', '$executeRawUnsafe', 'all', 'get', 'run', 'each', 'prepare', 'exec', 'literal']);
const SQL_TEXT = /\b(select\b[\s\S]*\bfrom|insert\s+into|update\b[\s\S]*\bset|delete\s+from|where\b|order\s+by)/i;
const FILE_CALL = /^fs(\/promises|\.promises)?\.(read|write|append|unlink|rm|createRead|createWrite|stat|lstat|open|cp|copyFile|rename|mkdir)/;
const HOLE = '\u0000';
const MAX_DEPTH = 8;
/** Expressions looked at before calls stop being entered. Functions that call each other multiply. */
const MAX_WORK = 150000;
const NOTHING = Object.freeze({});

/** @returns {Array|null} the findings, or null when the text is not a JavaScript file acorn can parse */
function analyzeFlow(code) {
  const ast = parse(code);
  if (!ast) return null;
  const lines = code.split('\n');
  const found = new Map();
  const entered = new Set();
  const stack = [];
  let ids = 0, work = 0;
  /** What is known now: binding id, or the text of a checked expression, to value. */
  let state = new Map();

  const text = node => code.slice(node.start, node.end);
  const step = (node, role, what) => ({ line: node.loc.start.line, role, what, code: lines[node.loc.start.line - 1].trim() });
  const outside = (node, what, weak) => ({ taint: [step(node, 'source', what)], weak, safe: [] });
  const then = (value, node, what) => {
    if (!value.taint) return value;
    const last = value.taint[value.taint.length - 1];
    if (last.line === node.loc.start.line) return value;
    return { ...value, taint: [...value.taint, step(node, 'step', what)] };
  };

  // ------------------------------------------------------------------ values

  function join(a, b) {
    if (!a || a === b) return b || NOTHING;
    if (!b) return a;
    const [first, second] = a.taint && !(a.weak && b.taint && !b.weak) ? [a, b] : [b, a];
    const out = { ...second, ...first };
    if (first.taint) out.safe = second.taint ? first.safe.filter(kind => second.safe.includes(kind)) : first.safe;
    return out;
  }

  /** The value of a string built from `parts`, of which holes are the unknown ones. */
  function build(parts) {
    let words = '', tainted = null;
    for (const part of parts) {
      words += part.text !== undefined ? part.text : HOLE;
      if (part.taint) tainted = tainted ? { ...join(tainted, part), props: undefined } : part;
    }
    return tainted ? { taint: tainted.taint, weak: tainted.weak, safe: tainted.safe, text: words } : { text: words };
  }

  // ------------------------------------------------------------------ names

  const scopeOf = parent => ({ names: new Map(), parent });
  const declare = (scope, name, value) => {
    const id = `#${ids++}`;
    scope.names.set(name, id);
    state.set(id, value || NOTHING);
  };
  const find = (scope, name) => {
    for (let s = scope; s; s = s.parent) if (s.names.has(name)) return s.names.get(name);
    return null;
  };

  function bind(pattern, value, scope, isNew) {
    if (!pattern) return;
    switch (pattern.type) {
      case 'Identifier': {
        const id = !isNew && find(scope, pattern.name);
        const next = then(value, pattern, `kept as ${pattern.name}`);
        if (id) {
          state.set(id, next);
          // a new value has not passed the old one's checks
          for (const key of state.keys()) if (key === `?${pattern.name}` || key.startsWith(`?${pattern.name}.`)) state.delete(key);
        } else declare(scope, pattern.name, next);
        break;
      }
      case 'AssignmentPattern': bind(pattern.left, join(value, evaluate(pattern.right, scope)), scope, isNew); break;
      case 'RestElement': bind(pattern.argument, value, scope, isNew); break;
      case 'ArrayPattern': pattern.elements.forEach(item => bind(item, member(value, null, pattern), scope, isNew)); break;
      case 'ObjectPattern':
        for (const property of pattern.properties) {
          if (property.type === 'RestElement') bind(property.argument, value, scope, isNew);
          else bind(property.value, member(value, property.key.name || property.key.value, property), scope, isNew);
        }
        break;
      case 'MemberExpression': assignMember(pattern, value, scope); break;
    }
  }

  function assignMember(node, value, scope) {
    const name = node.computed ? null : node.property.name;
    if (name === 'innerHTML' || name === 'outerHTML') report('html', value, node);
    const holder = evaluate(node.object, scope);
    if (name === 'exports' && node.object.name === 'module') return exported(value);
    if (node.object.name === 'exports' || (node.object.type === 'MemberExpression' && text(node.object) === 'module.exports')) return exported(value);
    if (name && node.object.type === 'Identifier') {
      const id = find(scope, node.object.name);
      if (id) state.set(id, { ...holder, props: { ...holder.props, [name]: value } });
    }
  }

  /** What `value.name` is. */
  function member(value, name, node) {
    if (value.request && REQUEST_PARTS.has(name)) return outside(node, `${value.request}.${name}`, false);
    if (value.location && LOCATION_PARTS.has(name)) return outside(node, `location.${name}`, false);
    if (name && value.props && Object.hasOwn(value.props, name)) return value.props[name];
    if (value.ref) return { ref: `${value.ref}.${name}` };
    if (name === 'length' || !value.taint) return NOTHING;
    const [source, ...rest] = value.taint;
    const more = name && !rest.length && source.line === node.loc.start.line && !source.what.includes(' ') ? [{ ...source, what: `${source.what}.${name}` }] : value.taint;
    return { taint: more, weak: value.weak, safe: value.safe };
  }

  // ------------------------------------------------------------------ expressions

  function evaluate(node, scope) {
    if (!node) return NOTHING;
    work++;
    switch (node.type) {
      case 'Literal':
        if (node.regex) return { regex: node.regex.pattern };
        return { text: String(node.value) };
      case 'TemplateLiteral': {
        const parts = [];
        node.quasis.forEach((quasi, i) => {
          parts.push({ text: quasi.value.cooked || '' });
          if (node.expressions[i]) parts.push(evaluate(node.expressions[i], scope));
        });
        return then(build(parts), node, 'put into a string');
      }
      case 'BinaryExpression': {
        const left = evaluate(node.left, scope), right = evaluate(node.right, scope);
        return node.operator === '+' ? then(build([left, right]), node, 'put into a string') : NOTHING;
      }
      case 'LogicalExpression': return join(evaluate(node.left, scope), evaluate(node.right, scope));
      case 'ConditionalExpression': {
        evaluate(node.test, scope);
        const before = state;
        const run = (branch, outcome) => { state = new Map(before); clear(node.test, outcome, scope); return evaluate(branch, scope); };
        const value = join(run(node.consequent, true), run(node.alternate, false));
        state = before;
        return value;
      }
      case 'Identifier': {
        if (state.has(`?${node.name}`)) return checked(node, state.get(find(scope, node.name)) || NOTHING);
        const id = find(scope, node.name);
        if (id) return state.get(id) || NOTHING;
        if (node.name === 'location') return { location: true };
        if (node.name === 'window' || node.name === 'document' || node.name === 'globalThis') return { props: { location: { location: true } }, ref: node.name };
        return { ref: node.name };
      }
      case 'MemberExpression': {
        if (node.computed) evaluate(node.property, scope);
        const name = node.computed ? (node.property.type === 'Literal' ? String(node.property.value) : null) : node.property.name;
        return checked(node, member(evaluate(node.object, scope), name, node));
      }
      case 'ChainExpression': case 'AwaitExpression': case 'YieldExpression': case 'SpreadElement': case 'ParenthesizedExpression':
        return evaluate(node.expression || node.argument, scope);
      case 'SequenceExpression': return node.expressions.map(item => evaluate(item, scope)).pop();
      case 'AssignmentExpression': {
        let value = evaluate(node.right, scope);
        if (node.operator === '+=') value = then(build([evaluate(node.left, scope), value]), node, 'put into a string');
        else if (node.operator !== '=') value = join(evaluate(node.left, scope), value);
        bind(node.left, value, scope, false);
        return value;
      }
      case 'ObjectExpression': {
        const props = {}; let all = NOTHING;
        for (const property of node.properties) {
          const value = evaluate(property.type === 'SpreadElement' ? property.argument : property.value, scope);
          if (property.type === 'SpreadElement') Object.assign(props, value.props);
          else if (!property.computed) props[property.key.name || property.key.value] = value;
          all = join(all, value);
        }
        return { taint: all.taint, weak: all.weak, safe: all.safe, props };
      }
      case 'ArrayExpression': {
        const all = node.elements.map(item => evaluate(item, scope)).reduce(join, NOTHING);
        return { taint: all.taint, weak: all.weak, safe: all.safe, list: true };
      }
      case 'ArrowFunctionExpression': case 'FunctionExpression': return { fn: node, scope };
      case 'ClassExpression': classBody(node, scope); return NOTHING;
      case 'UnaryExpression': case 'UpdateExpression': evaluate(node.argument, scope); return NOTHING;
      // sql`...${id}` hands the pieces over separately, which is the safe way to build a query
      case 'TaggedTemplateExpression': node.quasi.expressions.forEach(item => evaluate(item, scope)); return NOTHING;
      case 'NewExpression': return construct(node, scope);
      case 'CallExpression': return invoke(node, scope);
      default: return NOTHING;
    }
  }

  function construct(node, scope) {
    const args = node.arguments.map(item => evaluate(item, scope));
    const name = text(node.callee);
    if (name === 'Function') args.forEach(value => report('code', value, node));
    args.forEach(value => value.fn && enter(value, [], node));
    return PASSES_NEW.has(name) ? args.reduce(join, NOTHING) : NOTHING;
  }

  function invoke(node, scope) {
    const callee = node.callee;
    const method = callee.type === 'MemberExpression' && !callee.computed ? callee.property.name : null;
    const holder = method ? evaluate(callee.object, scope) : NOTHING;
    const target = method ? member(holder, method, callee) : evaluate(callee, scope);
    const name = method || callee.name || '';
    const args = node.arguments.map(item => evaluate(item, scope));

    if (name === 'require' && args[0] && args[0].text) return { ref: args[0].text.replace(/^node:/, '') };
    if (name === 'promisify' && args[0]) return args[0];
    if (holder.request && REQUEST_READS.has(name)) return outside(node, `${holder.request}.${name}()`, false);

    const ref = target.ref || name;
    sinks(node, name, ref, holder, args);

    // app.get('/orders/:id', guard, (req, res) => ...)
    if (method && VERBS.has(name) && args.some(value => value.fn) && (!holder.taint || (args[0].text || '').startsWith('/'))) {
      // a handler runs after the whole file has, so it can use what is defined below it
      args.forEach(value => value.fn && handlers.push({ value, args: handlerArgs(value.fn), then: state }));
      return NOTHING;
    }
    if (target.fn) return enter(target, args.map((value, i) => then(value, node.arguments[i], `passed to ${name || 'a function'}`)), node);
    if (args.some(value => value.fn)) {
      const given = ITERATES.has(name) && name !== 'reduce' ? holder : NOTHING;
      const results = args.filter(value => value.fn).map(value => enter(value, [given], node));
      if (['filter', 'find'].includes(name)) return holder;
      if (ITERATES.has(name)) return results.reduce(join, NOTHING);
      return NOTHING;
    }

    const cleans = Object.hasOwn(CLEANS, name) && CLEANS[name];
    const carried = holder.taint && !holder.request ? holder : PASSES.has(ref) || cleans ? args.reduce(join, NOTHING) : NOTHING;
    if (!carried.taint || cleans === 'all') return PASSES.has(ref) && args.length === 1 ? args[0] : NOTHING;
    const value = { taint: carried.taint, weak: carried.weak, safe: cleans ? [...carried.safe, ...cleans] : carried.safe };
    // trim() and the like keep the words around the hole; anything else may not
    return then(['trim', 'toString', 'toLowerCase', 'toUpperCase', 'String'].includes(name) ? { ...value, text: (holder.taint ? holder : args[0]).text } : value, node, `through ${name}()`);
  }

  const handlerArgs = fn => {
    const at = fn.params.length === 4 ? 1 : 0;
    const given = [];
    given[at] = { request: (fn.params[at] && fn.params[at].name) || 'req' };
    given[at + 1] = { response: true };
    return given;
  };

  /** Runs a function of this file with the given arguments and returns what it returns. */
  function enter({ fn, scope }, args, from) {
    entered.add(fn);
    if (work > MAX_WORK || stack.length >= MAX_DEPTH || stack.includes(fn)) return NOTHING;
    stack.push(fn);
    const inner = scopeOf(scope);
    fn.params.forEach((param, i) => bind(param, param.type === 'RestElement' ? args.slice(i).reduce(join, NOTHING) : args[i] || NOTHING, inner, true));
    let result = NOTHING;
    if (fn.body.type === 'BlockStatement') {
      const returned = [];
      fn.returned = returned;
      block(fn.body.body, inner, returned);
      result = returned.reduce(join, NOTHING);
    } else result = evaluate(fn.body, inner);
    stack.pop();
    return result.taint && from ? then(result, from, 'returned') : result;
  }

  // ------------------------------------------------------------------ sinks

  function sinks(node, name, ref, holder, args) {
    const [first = NOTHING, second = NOTHING, third = NOTHING] = args;
    const words = first.text || '';
    if (/^child_process\.exec(Sync)?$/.test(ref)) report('command', first, node);
    if (/^child_process\.(spawn|execFile)(Sync)?$/.test(ref)) {
      const options = second.list ? third : second;
      const shell = options.props && options.props.shell && options.props.shell.text;
      if (shell && shell !== 'false') { report('command', first, node); report('command', second, node); }
    }
    if (name === 'eval' || /^vm\.run/.test(ref) || (/^set(Timeout|Interval)$/.test(name) && !first.fn)) report('code', first, node);
    if (SQL_CALLS.has(name) && (SQL_TEXT.test(words) || name.endsWith('Unsafe'))) report('sql', first, node);
    if (FILE_CALL.test(ref)) report('path', first, node);
    if (holder.response && (name === 'sendFile' || name === 'download') && !(second.props && second.props.root)) report('path', first, node);
    if (/^(fetch|axios|got|undici\.fetch|node-fetch)$/.test(ref) || /^(axios|got|https?)\.(get|post|put|patch|delete|head|request)$/.test(ref)) {
      const address = first.props && first.props.url ? first.props.url : first;
      // the host is fixed once the text names it and ends it with a slash
      if (!/^https?:\/\/[^\u0000/]+\//.test(address.text || '')) report('url', address, node);
    }
    if (holder.response && ['send', 'write', 'end'].includes(name) && words.includes('<')) report('html', first, node);
    if (ref === 'document.write' || ref === 'document.writeln') report('html', first, node);
    if (name === 'insertAdjacentHTML') report('html', second, node);
    if (holder.response && name === 'redirect') {
      const to = args[args.length - 1] || NOTHING;
      if (!/^(\/[^\u0000/]|https?:\/\/[^\u0000/]+\/)/.test(to.text || '')) report('redirect', to, node);
    }
  }

  function report(kind, value, node) {
    if (!value || !value.taint || value.safe.includes(kind)) return;
    const rule = RULES[kind];
    const key = `${kind}:${node.loc.start.line}`;
    const known = found.get(key);
    if (known && (!known.weak || value.weak)) return;
    const path = [...value.taint.filter(s => s.line !== node.loc.start.line || s.role === 'source'), step(node, 'sink', rule.title)];
    found.set(key, {
      weak: value.weak,
      type: 'security',
      category: rule.category,
      severity: value.weak ? LOWER[rule.severity] : rule.severity,
      title: rule.title,
      line: node.loc.start.line,
      description: `${rule.description} It comes from ${value.taint[0].what}, line ${value.taint[0].line}.`,
      code: lines[node.loc.start.line - 1].trim(),
      fix: rule.fix,
      references: [],
      path,
    });
  }

  // ------------------------------------------------------------------ checks

  /** A value that passed a check is no longer dangerous for the kinds that check covers. */
  function checked(node, value) {
    const kinds = value.taint && state.get(`?${text(node)}`);
    if (!kinds) return value;
    return kinds === 'all' ? NOTHING : { ...value, safe: [...value.safe, ...kinds] };
  }

  /** Records what `test` being `outcome` proves about the expressions in it. */
  function clear(test, outcome, scope) {
    const pass = (node, kinds) => {
      if (node && (node.type === 'Identifier' || node.type === 'MemberExpression')) state.set(`?${text(node)}`, kinds);
    };
    if (test.type === 'UnaryExpression' && test.operator === '!') return clear(test.argument, !outcome, scope);
    if (test.type === 'LogicalExpression') {
      if ((test.operator === '&&') === outcome) { clear(test.left, outcome, scope); clear(test.right, outcome, scope); }
      return;
    }
    if (test.type === 'BinaryExpression') {
      const equal = /^===?$/.test(test.operator), unequal = /^!==?$/.test(test.operator);
      if (!(equal && outcome) && !(unequal && !outcome)) return;
      const [subject, against] = test.right.type === 'Literal' ? [test.left, test.right] : [test.right, test.left];
      if (against.type !== 'Literal') return;
      if (subject.type === 'UnaryExpression' && subject.operator === 'typeof') { if (['number', 'boolean'].includes(against.value)) pass(subject.argument, 'all'); }
      else if (against.value !== null) pass(subject, 'all');
      return;
    }
    if (test.type !== 'CallExpression' || !outcome) return;
    const callee = test.callee, name = callee.property ? callee.property.name : callee.name, arg = test.arguments[0];
    if (name === 'isInteger' || name === 'isFinite') return pass(arg, 'all');
    if (callee.type !== 'MemberExpression') return;
    const holder = evaluate(callee.object, scope);
    // an unanchored pattern only proves that some part of the value is fine
    if (name === 'test' && holder.regex && /^\^[\s\S]*\$$/.test(holder.regex) && !/\.[*+]/.test(holder.regex)) pass(arg, 'all');
    if ((name === 'includes' || name === 'has') && !holder.taint) pass(arg, 'all');
    if (name === 'startsWith') {
      const prefix = evaluate(arg, scope);
      if (prefix.taint) return;
      if (/^https?:\/\/[^/]+\//.test(prefix.text || '')) pass(callee.object, ['url', 'redirect']);
      else if (!/^https?:/.test(prefix.text || '')) pass(callee.object, ['path']);
    }
  }

  // ------------------------------------------------------------------ statements

  const merge = states => {
    const alive = states.filter(Boolean);
    if (!alive.length) return null;
    const out = new Map(alive[0]);
    for (const other of alive.slice(1)) {
      for (const [key, value] of other) if (key[0] === '#') out.set(key, out.has(key) ? join(out.get(key), value) : value);
      // a check counts only if every way here passed it
      for (const key of out.keys()) if (key[0] === '?' && out.get(key) !== other.get(key)) out.delete(key);
    }
    return out;
  };

  /** Runs statements in order; true when they always leave the block. */
  function block(body, scope, returned) {
    for (const node of body) {
      const it = node.declaration && node.type.startsWith('Export') ? node.declaration : node;
      if (it.type === 'FunctionDeclaration') declare(scope, it.id ? it.id.name : 'default', { fn: it, scope });
    }
    for (const node of body) if (run(node, scope, returned)) return true;
    return false;
  }

  function run(node, scope, returned) {
    if (!node) return false;
    /** Runs one branch from `from` and gives back the state after it, or null if it left. */
    const branch = (from, body, before) => {
      state = new Map(from);
      work += from.size >> 3; // copying what is known costs too
      if (before) before();
      return body && run(body, scope, returned) ? null : state;
    };
    const after = states => {
      const next = merge(states);
      if (next) state = next;
      return !next;
    };
    switch (node.type) {
      case 'ExpressionStatement': evaluate(node.expression, scope); return false;
      case 'VariableDeclaration':
        for (const { id, init } of node.declarations) bind(id, evaluate(init, scope), scope, true);
        return false;
      case 'ReturnStatement': returned.push(evaluate(node.argument, scope)); return true;
      case 'ThrowStatement': evaluate(node.argument, scope); return true;
      case 'BreakStatement': case 'ContinueStatement': return true;
      case 'BlockStatement': return block(node.body, scopeOf(scope), returned);
      case 'IfStatement': {
        evaluate(node.test, scope);
        const from = state;
        return after([
          branch(from, node.consequent, () => clear(node.test, true, scope)),
          branch(from, node.alternate, () => clear(node.test, false, scope)),
        ]);
      }
      case 'ForStatement': case 'WhileStatement': case 'DoWhileStatement': case 'ForOfStatement': case 'ForInStatement': {
        const inner = scopeOf(scope);
        if (node.init) node.init.type === 'VariableDeclaration' ? run(node.init, inner, returned) : evaluate(node.init, inner);
        // twice, so a value carried from one round to the next is seen
        for (let round = 0; round < 2; round++) {
          const from = state;
          if (node.right) {
            const each = member(evaluate(node.right, inner), null, node.right);
            const left = node.left.type === 'VariableDeclaration' ? node.left.declarations[0].id : node.left;
            bind(left, node.type === 'ForOfStatement' ? each : NOTHING, inner, node.left.type === 'VariableDeclaration');
          }
          evaluate(node.test, inner);
          const start = state;
          state = new Map(start);
          run(node.body, inner, returned);
          evaluate(node.update, inner);
          state = merge([from, start, state]);
        }
        return false;
      }
      case 'TryStatement': {
        const from = state;
        const done = branch(from, node.block);
        const caught = node.handler ? (() => {
          state = merge([from, done]);
          const inner = scopeOf(scope);
          if (node.handler.param) bind(node.handler.param, NOTHING, inner, true);
          return block(node.handler.body.body, inner, returned) ? null : state;
        })() : null;
        const left = after([done, caught]);
        if (left) state = new Map(from);
        return (node.finalizer && run(node.finalizer, scope, returned)) || left;
      }
      case 'SwitchStatement': {
        const subject = node.discriminant;
        evaluate(subject, scope);
        const from = state;
        const ends = node.cases.map(one => {
          state = new Map(from);
          if (one.test && one.test.type === 'Literal' && (subject.type === 'Identifier' || subject.type === 'MemberExpression')) state.set(`?${text(subject)}`, 'all');
          const inner = scopeOf(scope);
          const last = one.consequent[one.consequent.length - 1];
          const breaks = last && (last.type === 'BreakStatement' || (last.type === 'BlockStatement' && last.body.some(s => s.type === 'BreakStatement')));
          return block(one.consequent, inner, returned) && !breaks ? null : state;
        });
        return after(node.cases.some(one => !one.test) ? ends : [from, ...ends]);
      }
      case 'LabeledStatement': return run(node.body, scope, returned);
      case 'ClassDeclaration': classBody(node, scope); return false;
      case 'ImportDeclaration':
        for (const it of node.specifiers) {
          const from = node.source.value.replace(/^node:/, '');
          declare(scope, it.local.name, { ref: it.type === 'ImportSpecifier' ? `${from}.${it.imported.name}` : from });
        }
        return false;
      case 'ExportDefaultDeclaration': case 'ExportNamedDeclaration': {
        const it = node.declaration;
        if (!it) { for (const one of node.specifiers) if (find(scope, one.local.name)) exported(state.get(find(scope, one.local.name))); return false; }
        if (it.type === 'FunctionDeclaration') exported({ fn: it, scope });
        else if (it.type === 'VariableDeclaration') { run(it, scope, returned); for (const one of it.declarations) if (one.id.type === 'Identifier') exported(state.get(find(scope, one.id.name))); }
        else if (it.type === 'ClassDeclaration') classBody(it, scope);
        else exported(evaluate(it, scope));
        return false;
      }
      default: return false;
    }
  }

  function classBody(node, scope) {
    for (const item of node.body.body) if (item.value) {
      const value = evaluate(item.value, scope);
      if (value.fn) later.push(value);
    }
  }

  // ------------------------------------------------------------------ entry points

  /** Functions other files can call, run once the whole file is known. */
  const open = [], later = [], handlers = [];
  function exported(value) {
    if (!value) return;
    if (value.fn) open.push(value);
    for (const one of Object.values(value.props || {})) if (one.fn) open.push(one);
  }
  const looksLikeHandler = fn => {
    const at = fn.params.length === 4 ? 1 : 0;
    return fn.params.length > at + 1 && /^_?(req|request)$/.test(fn.params[at].name) && /^_?(res|response|reply)$/.test(fn.params[at + 1].name);
  };
  const isNextRoute = fn => fn.id && /^(GET|POST|PUT|PATCH|DELETE)$/.test(fn.id.name);

  const top = scopeOf(null);
  block(ast.body, top, []);
  const rest = state;
  const from = (value, args) => { state = new Map(rest); enter(value, args); serve(); };
  const serve = () => {
    while (handlers.length && work <= MAX_WORK) {
      const { value, args, then: seen } = handlers.shift();
      // names inside a function come from when it was registered, the file's own from its end
      state = new Map([...seen, ...rest]);
      enter(value, args);
    }
  };
  serve();
  for (const value of [...open, ...later]) {
    const { fn } = value;
    if (looksLikeHandler(fn)) from(value, handlerArgs(fn));
    else if (isNextRoute(fn)) from(value, [{ request: fn.params[0] ? fn.params[0].name || 'request' : 'request' }]);
    else if (open.includes(value)) {
      const name = fn.id ? fn.id.name : 'an exported function';
      from(value, fn.params.map(param => {
        const label = param.type === 'AssignmentPattern' ? param.left : param;
        return outside(param, `${label.type === 'Identifier' ? label.name : 'an argument'}, which the caller of ${name} chooses`, true);
      }));
    }
  }
  // whatever nothing in the file called may still be a handler or hold one
  for (const id of top.names.values()) {
    const value = rest.get(id);
    if (value && value.fn && !entered.has(value.fn)) from(value, looksLikeHandler(value.fn) ? handlerArgs(value.fn) : []);
  }

  return [...found.values()].map(({ weak, ...finding }) => finding).sort((a, b) => a.line - b.line);
}

function parse(code) {
  for (const sourceType of ['module', 'script']) {
    try {
      return acorn.parse(code, { ecmaVersion: 'latest', sourceType, locations: true, allowHashBang: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true });
    } catch { /* try the other kind */ }
  }
  return null;
}

module.exports = { analyzeFlow };

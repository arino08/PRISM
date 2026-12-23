/**
 * Small JavaScript programs with the findings they should give: `bad` ones have a hole of that kind,
 * `ok` ones look similar and do not. Written by hand for this project, so the score they give says how
 * the analyzer does on these shapes, not on the world's code.
 */
const route = body => `const cp = require('child_process');\nconst fs = require('fs');\nconst path = require('path');\napp.get('/x', async (req, res) => {\n${body}\n});`;

module.exports = [
  // SQL
  ['bad', 'sql', 'joined in place', route('db.query("SELECT * FROM orders WHERE id = " + req.params.id);')],
  ['bad', 'sql', 'joined, then used two lines later', route('const id = req.params.id;\nconst sql = "SELECT * FROM orders WHERE id = " + id;\nawait db.query(sql);')],
  ['bad', 'sql', 'template kept in a variable', route('const { name } = req.body;\nconst sql = `SELECT * FROM users WHERE name = \'${name}\'`;\nawait db.query(sql);')],
  ['bad', 'sql', 'built with +=', route('let sql = "SELECT * FROM t WHERE 1=1";\nif (req.query.tag) sql += " AND tag = \'" + req.query.tag + "\'";\nawait db.query(sql);')],
  ['bad', 'sql', 'through a helper', `const byName = name => db.query("SELECT * FROM users WHERE name = '" + name + "'");\n${route('res.json(await byName(req.query.name));')}`],
  ['bad', 'sql', 'sort column', route('const rows = await db.query(`SELECT * FROM t ORDER BY ${req.query.sort}`);')],
  ['bad', 'sql', 'an unanchored check proves nothing', route('if (!/[a-z]+/.test(req.query.t)) return;\nawait db.query("SELECT * FROM " + req.query.t);')],
  ['ok', 'sql', 'parameterised', route('await db.query("SELECT * FROM orders WHERE id = $1", [req.params.id]);')],
  ['ok', 'sql', 'constant table name', route('const TABLE = "orders";\nawait db.query("SELECT * FROM " + TABLE);')],
  ['ok', 'sql', 'constant in a template', route('const TABLE = "orders";\nawait db.query(`SELECT * FROM ${TABLE} WHERE id = $1`, [req.params.id]);')],
  ['ok', 'sql', 'made a number first', route('const id = Number(req.params.id);\nawait db.query("SELECT * FROM orders WHERE id = " + id);')],
  ['ok', 'sql', 'sort column from a list', route('const sort = req.query.sort;\nif (!["id", "name"].includes(sort)) return res.sendStatus(400);\nawait db.query(`SELECT * FROM t ORDER BY ${sort}`);')],
  ['ok', 'sql', 'tagged template', route('await sql`SELECT * FROM orders WHERE id = ${req.params.id}`;')],
  ['ok', 'sql', 'a sentence, not a query', route('res.json({ message: "Select a plan from the list, " + req.query.name });')],
  // command
  ['bad', 'command', 'template in exec', route('cp.exec(`ping ${req.query.host}`);')],
  ['bad', 'command', 'destructured and promisified', `const { exec } = require('child_process');\nconst { promisify } = require('util');\nconst run = promisify(exec);\napp.post('/clone', async (req, res) => {\n  const url = req.body.url;\n  await run('git clone ' + url);\n});`],
  ['bad', 'command', 'exported function', `const { execSync } = require('child_process');\nfunction resize(file, width) {\n  execSync('convert ' + file + ' -resize ' + width + ' out.png');\n}\nmodule.exports = { resize };`],
  ['bad', 'command', 'helper defined below the handler', `const { exec } = require('child_process');\napp.post('/clone', (req, res) => {\n  clone(req.body.repo);\n});\nconst clone = url => exec(\`git clone ${'${url}'}\`);`],
  ['bad', 'command', 'handler registered inside a function', `const { exec } = require('child_process');\nmodule.exports = router => {\n  const run = text => exec(text);\n  router.get('/x', (req, res) => run('ping ' + req.query.host));\n};`],
  ['bad', 'command', 'spawn with a shell', route('cp.spawn("grep " + req.query.q, { shell: true });')],
  ['bad', 'command', 'a prefix check does not stop a shell', route('const url = req.body.url;\nif (!url.startsWith("https://github.com/")) return;\ncp.exec(`git clone ${url}`);')],
  ['ok', 'command', 'execFile takes arguments apart', route('cp.execFile("ping", ["-c", "1", req.query.host]);')],
  ['ok', 'command', 'constant folder', route('const DIR = "/var/log";\ncp.exec(`ls ${DIR}`);')],
  ['ok', 'command', 'checked against an anchored pattern', route('const host = req.query.host;\nif (!/^[a-z0-9-]+$/.test(host)) return res.sendStatus(400);\ncp.exec(`ping ${host}`);')],
  ['ok', 'command', 'RegExp exec is not a shell', route('const found = /a(b)/.exec(req.query.q);\nres.json(found);')],
  // code
  ['bad', 'code', 'eval', route('res.json(eval(req.query.sum));')],
  ['bad', 'code', 'new Function', route('const f = new Function("x", req.body.code);\nres.json(f(1));')],
  ['ok', 'code', 'table of operations', route('const ops = { add: (a, b) => a + b };\nconst op = ops[req.query.op];\nres.json(op(1, 2));')],
  // path
  ['bad', 'path', 'joined into a folder', route('const file = path.join("/srv/files", req.params.name);\nfs.readFile(file, (e, data) => res.send(data));')],
  ['bad', 'path', 'sendFile', route('res.sendFile("/srv/files/" + req.params.name);')],
  ['ok', 'path', 'basename', route('fs.readFile(path.join("/srv/files", path.basename(req.params.name)), cb);')],
  ['ok', 'path', 'resolved, then checked', route('const file = path.resolve("/srv/files", req.params.name);\nif (!file.startsWith("/srv/files/")) return res.sendStatus(403);\nfs.readFile(file, cb);')],
  ['ok', 'path', 'sendFile with a root', route('res.sendFile(req.params.name, { root: "/srv/files" });')],
  // address
  ['bad', 'url', 'fetch what the client names', route('const page = await fetch(req.query.url);')],
  ['bad', 'url', 'client picks the host', route('await axios.get(`https://${req.query.region}.example.com/data`);')],
  ['ok', 'url', 'fixed host', route('await fetch(`https://api.example.com/users/${req.params.id}`);')],
  // page
  ['bad', 'html', 'echoed into markup', route('res.send("<h1>Hello " + req.query.name + "</h1>");')],
  ['bad', 'html', 'from the address bar', 'const name = new URLSearchParams(location.search).get("name");\ndocument.querySelector("#hi").innerHTML = "Hello " + name;'],
  ['ok', 'html', 'constant markup', 'const icon = "<svg></svg>";\ndocument.querySelector("#icon").innerHTML = icon;'],
  ['ok', 'html', 'escaped', route('res.send(`<h1>${escapeHtml(req.query.name)}</h1>`);')],
  // redirect
  ['bad', 'redirect', 'next page from the query', route('res.redirect(req.query.next);')],
  ['ok', 'redirect', 'own path', route('res.redirect(`/users/${req.params.id}`);')],
];

// Real output of PRISM's pattern analyzers (backend/src/services/analyzers) for DEMO_CODE,
// minus a second line-3 secret match (Stripe key) that duplicates the generic one.
// Regenerate if the rules change; the landing page must never show invented findings.
export const DEMO_CODE = "import express from 'express';\nconst app = express();\nconst API_KEY = \"sk_live_51HqK2xE4vR9tN3pL8mW\";\n\napp.get('/users/:id', async (req, res) => {\n  const user = await db.query(\"SELECT * FROM users WHERE id = \" + req.params.id);\n  res.send(`<h1>Welcome back, ${user.name}</h1>`);\n});\n\napp.get('/orders', async (req, res) => {\n  const orders = await Order.find();\n  for (const order of orders) {\n    order.items = await Item.find({ orderId: order.id });\n  }\n  try {\n    audit(req.user, orders);\n  } catch (e) {}\n  res.json(orders);\n});\n\nvar retries = 3;";

export const DEMO_ISSUES = [
  {
    "line": 6,
    "severity": "critical",
    "type": "security",
    "title": "SQL Injection (Concatenated Query)",
    "description": "A SQL statement is assembled by appending a variable to a string literal, so the variable can rewrite the query.",
    "fix": "Use parameterized queries: db.query('SELECT * FROM users WHERE id = ?', [id])"
  },
  {
    "line": 3,
    "severity": "critical",
    "type": "security",
    "title": "Generic Hardcoded Secret",
    "description": "Detected a potential hardcoded password, API key, or token.",
    "fix": "Store secrets in environment variables."
  },
  {
    "line": 7,
    "severity": "high",
    "type": "security",
    "title": "Reflected XSS (Server Response)",
    "description": "User-influenced data is interpolated into an HTML response without escaping.",
    "fix": "Render through an auto-escaping template engine, or escape values before interpolating."
  },
  {
    "line": 13,
    "severity": "high",
    "type": "performance",
    "title": "N+1 Query Detected",
    "description": "Database query inside a loop causes exponential performance degradation.",
    "fix": "Batch fetch data before the loop using \"IN\" clause."
  },
  {
    "line": 17,
    "severity": "low",
    "type": "quality",
    "title": "Empty Catch Block",
    "description": "Silencing errors makes debugging impossible.",
    "fix": "Log the error or add a comment explaining why it is silenced."
  },
  {
    "line": 21,
    "severity": "low",
    "type": "quality",
    "title": "Deprecated \"var\" Keyword",
    "description": "var has loose scoping rules.",
    "fix": "Use const (default) or let (for reassignment)."
  }
];

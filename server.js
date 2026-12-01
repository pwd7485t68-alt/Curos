require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Database = require("better-sqlite3");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "contamgg4@gmail.com").toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error("Configure JWT_SECRET com pelo menos 32 caracteres no arquivo .env");
  process.exit(1);
}
if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10) {
  console.error("Configure ADMIN_PASSWORD com pelo menos 10 caracteres no arquivo .env");
  process.exit(1);
}

const dataDir = path.join(__dirname, "data");
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, "cutski.db"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  paid INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  mp_payment_id TEXT UNIQUE,
  status TEXT NOT NULL,
  amount REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS progress (
  user_id INTEGER NOT NULL,
  lesson_id INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(user_id, lesson_id)
);
`);

const existingAdmin = db.prepare("SELECT id FROM users WHERE email = ?").get(ADMIN_EMAIL);
if (!existingAdmin) {
  const hash = bcrypt.hashSync(ADMIN_PASSWORD, 12);
  db.prepare("INSERT INTO users(name,email,password_hash,role,paid) VALUES(?,?,?,?,1)")
    .run("Administrador", ADMIN_EMAIL, hash, "admin");
}
if (!db.prepare("SELECT value FROM settings WHERE key='mp_access_token'").get()) {
  db.prepare("INSERT INTO settings(key,value) VALUES('mp_access_token',?)")
    .run(process.env.MERCADOPAGO_ACCESS_TOKEN || "");
}

const lessons = [
  ["Começando no estilo Cutski", "Entenda a estrutura de vídeos curtos de Roblox, ritmo e retenção.", "Introdução"],
  ["Ideias e histórias que prendem", "Como criar uma ideia, gancho inicial, conflito e reviravolta.", "Roteiro"],
  ["Roteiro em 15 cenas", "Divida uma história de 1 minuto em 15 cenas com continuidade.", "Roteiro"],
  ["Personagens e cenários Roblox", "Planeje personagens, roupas, ambientes e consistência visual.", "Visual"],
  ["Prompts para imagens com IA", "Escreva prompts claros para gerar imagens de cada cena.", "IA"],
  ["Transformando imagens em vídeo", "Planeje movimentos, câmera e duração de cada take.", "IA"],
  ["Narração e diálogos", "Crie falas, voz de narrador e interpretação.", "Áudio"],
  ["Edição no CapCut", "Monte a sequência, corte pausas e sincronize os elementos.", "Edição"],
  ["Legendas, música e efeitos", "Use legendas legíveis, trilha e efeitos sonoros.", "Edição"],
  ["Exportação e publicação", "Configurações de vídeo vertical e checklist final.", "Publicação"]
];

function tokenFor(user) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
}
function auth(req, res, next) {
  const raw = req.headers.authorization || "";
  const token = raw.startsWith("Bearer ") ? raw.slice(7) : "";
  try {
    if (!token) throw new Error("missing");
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Faça login novamente." });
  }
}
function admin(req, res, next) {
  if (req.user?.role !== "admin" || req.user.email !== ADMIN_EMAIL) {
    return res.status(403).json({ error: "Acesso exclusivo do administrador." });
  }
  next();
}
function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, paid: !!user.paid };
}
function getMpToken() {
  return db.prepare("SELECT value FROM settings WHERE key='mp_access_token'").get()?.value || "";
}

app.get("/api/health", (_req, res) => res.json({ ok: true, course: "Curso Cutski Pro" }));

app.post("/api/register", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    return res.status(400).json({ error: "Informe nome, e-mail válido e senha com pelo menos 8 caracteres." });
  }
  if (email === ADMIN_EMAIL) return res.status(400).json({ error: "Este e-mail é reservado ao administrador." });
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = db.prepare("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)").run(name, email, hash);
    const user = db.prepare("SELECT * FROM users WHERE id=?").get(result.lastInsertRowid);
    res.json({ token: tokenFor(user), user: safeUser(user) });
  } catch {
    res.status(409).json({ error: "Este e-mail já está cadastrado." });
  }
});

app.post("/api/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "E-mail ou senha incorretos." });
  }
  res.json({ token: tokenFor(user), user: safeUser(user) });
});

app.get("/api/me", auth, (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id);
  if (!user) return res.status(404).json({ error: "Conta não encontrada." });
  res.json({ user: safeUser(user) });
});

app.get("/api/lessons", auth, (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id);
  if (!user || (!user.paid && user.role !== "admin")) {
    return res.status(403).json({ error: "O curso é liberado após a confirmação do pagamento Pix." });
  }
  const done = new Set(db.prepare("SELECT lesson_id FROM progress WHERE user_id=? AND done=1").all(user.id).map(x => x.lesson_id));
  res.json({ lessons: lessons.map((l, i) => ({ id: i + 1, title: l[0], description: l[1], category: l[2], done: done.has(i + 1) })) });
});

app.post("/api/progress/:id", auth, (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id);
  const id = Number(req.params.id);
  if (!user || (!user.paid && user.role !== "admin") || !Number.isInteger(id) || id < 1 || id > lessons.length) {
    return res.status(403).json({ error: "Não foi possível atualizar o progresso." });
  }
  db.prepare("INSERT INTO progress(user_id,lesson_id,done) VALUES(?,?,1) ON CONFLICT(user_id,lesson_id) DO UPDATE SET done=1").run(user.id, id);
  res.json({ ok: true });
});

app.post("/api/checkout", auth, async (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id);
  if (!user) return res.status(404).json({ error: "Conta não encontrada." });
  if (user.paid) return res.json({ alreadyPaid: true });
  const accessToken = getMpToken();
  if (!accessToken) return res.status(503).json({ error: "Pix ainda não configurado. O administrador precisa adicionar o Access Token no painel ADM." });

  try {
    const response = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": `cutski-${user.id}-${Date.now()}`
      },
      body: JSON.stringify({
        transaction_amount: 29.90,
        description: "Curso Cutski Pro",
        payment_method_id: "pix",
        payer: { email: user.email, first_name: user.name }
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Falha ao criar cobrança Pix.");
    db.prepare("INSERT INTO payments(user_id,mp_payment_id,status,amount) VALUES(?,?,?,?)")
      .run(user.id, String(data.id), data.status || "pending", 29.90);
    const tx = data.point_of_interaction?.transaction_data || {};
    res.json({ paymentId: data.id, status: data.status, qrCode: tx.qr_code, qrCodeBase64: tx.qr_code_base64, ticketUrl: tx.ticket_url });
  } catch (e) {
    res.status(502).json({ error: "Não foi possível gerar o Pix: " + e.message });
  }
});

async function updatePayment(paymentId) {
  const accessToken = getMpToken();
  if (!accessToken) return;
  const response = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { "Authorization": `Bearer ${accessToken}` }
  });
  if (!response.ok) return;
  const payment = await response.json();
  const row = db.prepare("SELECT * FROM payments WHERE mp_payment_id=?").get(String(payment.id));
  if (!row) return;
  db.prepare("UPDATE payments SET status=? WHERE mp_payment_id=?").run(payment.status, String(payment.id));
  if (payment.status === "approved" && Number(payment.transaction_amount) === 29.9) {
    db.prepare("UPDATE users SET paid=1 WHERE id=?").run(row.user_id);
  }
}
app.post("/api/webhooks/mercadopago", async (req, res) => {
  try {
    const paymentId = req.body?.data?.id || req.query["data.id"];
    if (paymentId) await updatePayment(paymentId);
    res.sendStatus(200);
  } catch {
    res.sendStatus(200);
  }
});
app.get("/api/payment-status/:id", auth, async (req, res) => {
  const row = db.prepare("SELECT * FROM payments WHERE mp_payment_id=? AND user_id=?").get(String(req.params.id), req.user.id);
  if (!row) return res.status(404).json({ error: "Pagamento não encontrado." });
  await updatePayment(req.params.id);
  const updated = db.prepare("SELECT status FROM payments WHERE mp_payment_id=?").get(String(req.params.id));
  const user = db.prepare("SELECT paid FROM users WHERE id=?").get(req.user.id);
  res.json({ status: updated.status, paid: !!user.paid });
});

app.get("/api/admin/overview", auth, admin, (_req, res) => {
  const students = db.prepare("SELECT id,name,email,paid,created_at FROM users WHERE role='student' ORDER BY id DESC").all();
  const payments = db.prepare("SELECT p.mp_payment_id,p.status,p.amount,p.created_at,u.email FROM payments p JOIN users u ON u.id=p.user_id ORDER BY p.id DESC LIMIT 100").all();
  const token = getMpToken();
  res.json({
    students,
    payments,
    stats: {
      students: students.length,
      paid: students.filter(s => s.paid).length,
      revenue: db.prepare("SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE status='approved'").get().total
    },
    mpConfigured: !!token,
    mpMasked: token ? `${token.slice(0, 7)}••••••••${token.slice(-4)}` : ""
  });
});
app.put("/api/admin/mercadopago", auth, admin, (req, res) => {
  const value = String(req.body.accessToken || "").trim();
  if (value && !value.startsWith("APP_USR-") && !value.startsWith("TEST-")) {
    return res.status(400).json({ error: "Confira o Access Token informado. Não foi salvo." });
  }
  db.prepare("INSERT INTO settings(key,value) VALUES('mp_access_token',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(value);
  res.json({ ok: true, configured: !!value });
});
app.post("/api/admin/students/:id/access", auth, admin, (req, res) => {
  const paid = req.body.paid ? 1 : 0;
  db.prepare("UPDATE users SET paid=? WHERE id=? AND role='student'").run(paid, Number(req.params.id));
  res.json({ ok: true });
});
app.get("/api/admin/config", auth, admin, (_req, res) => res.json({ email: ADMIN_EMAIL, price: "R$ 29,90", mpConfigured: !!getMpToken() }));

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`Curso Cutski Pro rodando em ${BASE_URL}`));

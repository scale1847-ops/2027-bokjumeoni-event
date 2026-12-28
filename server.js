const express = require("express");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const path = require("path");

const app = express();
const db = new Database(process.env.DB_FILE || "event.sqlite");
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY;

if (!ADMIN_KEY) {
  console.error("ADMIN_KEY 환경변수를 설정해야 합니다.");
  process.exit(1);
}

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS codes (
  code TEXT PRIMARY KEY,
  used INTEGER NOT NULL DEFAULT 0,
  prize TEXT,
  used_at TEXT
);
`);

const prizes = [
  { name: "30분 이용권", weight: 25 },
  { name: "1시간 이용권", weight: 25 },
  { name: "2시간 이용권", weight: 25 },
  { name: "3시간 이용권", weight: 24 },
  { name: "10시간 이용권", weight: 1 }
];

function makeCode() {
  return crypto.randomBytes(4).toString("hex").toUpperCase();
}
function drawPrize() {
  const n = crypto.randomInt(100);
  let total = 0;
  for (const p of prizes) {
    total += p.weight;
    if (n < total) return p.name;
  }
  return prizes[0].name;
}
function requireAdmin(req, res, next) {
  const key = req.get("x-admin-key");
  if (!key || key !== ADMIN_KEY) return res.status(401).json({ error: "관리자 인증에 실패했습니다." });
  next();
}

const count = db.prepare("SELECT COUNT(*) AS n FROM codes").get().n;
if (count === 0) {
  const insert = db.prepare("INSERT INTO codes(code) VALUES(?)");
  const batch = db.transaction(() => {
    const used = new Set();
    while (used.size < 300) {
      const code = makeCode();
      if (!used.has(code)) {
        used.add(code);
        insert.run(code);
      }
    }
  });
  batch();
}

const redeem = db.transaction((code) => {
  const row = db.prepare("SELECT code, used FROM codes WHERE code = ?").get(code);
  if (!row) return { status: "invalid" };
  if (row.used) return { status: "used" };
  const prize = drawPrize();
  const result = db.prepare(
    "UPDATE codes SET used=1, prize=?, used_at=? WHERE code=? AND used=0"
  ).run(prize, new Date().toISOString(), code);
  if (result.changes !== 1) return { status: "used" };
  return { status: "ok", prize };
});

app.post("/api/redeem", (req, res) => {
  const code = String(req.body.code || "").trim().toUpperCase();
  if (!/^[A-F0-9]{8}$/.test(code)) return res.status(400).json({ error: "참여 코드를 확인해주세요." });
  const result = redeem(code);
  if (result.status === "invalid") return res.status(404).json({ error: "존재하지 않는 참여 코드입니다." });
  if (result.status === "used") return res.status(409).json({ error: "이미 사용한 참여 코드입니다." });
  res.json({ prize: result.prize });
});

app.get("/api/admin/stats", requireAdmin, (req, res) => {
  const total = db.prepare("SELECT COUNT(*) AS n FROM codes").get().n;
  const used = db.prepare("SELECT COUNT(*) AS n FROM codes WHERE used=1").get().n;
  const byPrize = db.prepare("SELECT prize, COUNT(*) AS count FROM codes WHERE used=1 GROUP BY prize").all();
  res.json({ total, used, remaining: total-used, byPrize });
});

app.get("/api/admin/codes", requireAdmin, (req, res) => {
  const rows = db.prepare("SELECT code, used, prize, used_at FROM codes ORDER BY code").all();
  res.json(rows);
});

app.get("/api/admin/export", requireAdmin, (req, res) => {
  const rows = db.prepare("SELECT code, used, prize, used_at FROM codes ORDER BY code").all();
  const csv = ["코드,사용여부,당첨쿠폰,사용시각", ...rows.map(r =>
    [r.code, r.used ? "사용" : "미사용", r.prize || "", r.used_at || ""].map(v => `"${String(v).replace(/"/g,'""')}"`).join(",")
  )].join("\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="bokjumeoni-codes.csv"');
  res.send("\uFEFF" + csv);
});

app.listen(PORT, () => console.log(`Event app listening on ${PORT}`));

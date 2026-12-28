
const express = require("express");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY;

if (!ADMIN_KEY) {
  console.error("ADMIN_KEY 환경변수를 설정해야 합니다.");
  process.exit(1);
}

const db = new Database(process.env.DB_FILE || "event.sqlite");

db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 5000");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

db.exec(`
CREATE TABLE IF NOT EXISTS participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT NOT NULL UNIQUE,
  prize TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

const prizes = [
  { name: "30분 이용권", weight: 25 },
  { name: "1시간 이용권", weight: 25 },
  { name: "2시간 이용권", weight: 25 },
  { name: "3시간 이용권", weight: 24 },
  { name: "10시간 이용권", weight: 1 }
];

function drawPrize() {
  const n = crypto.randomInt(100);
  let total = 0;

  for (const prize of prizes) {
    total += prize.weight;
    if (n < total) return prize.name;
  }

  return prizes[0].name;
}

function requireAdmin(req, res, next) {
  const key = req.get("x-admin-key");

  if (!key || key !== ADMIN_KEY) {
    return res.status(401).json({
      error: "관리자 인증에 실패했습니다."
    });
  }

  next();
}

const findParticipant = db.prepare(
  "SELECT prize FROM participants WHERE device_id = ?"
);

const insertParticipant = db.prepare(`
  INSERT INTO participants (device_id, prize, created_at)
  VALUES (?, ?, ?)
`);

const redeem = db.transaction((deviceId) => {
  const existing = findParticipant.get(deviceId);

  if (existing) {
    return { status: "used", prize: existing.prize };
  }

  const prize = drawPrize();

  try {
    insertParticipant.run(
      deviceId,
      prize,
      new Date().toISOString()
    );

    return { status: "ok", prize };
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return { status: "used" };
    }

    throw error;
  }
});

app.post("/api/redeem", (req, res) => {
  const deviceId = String(req.body?.deviceId || "");

  const validUUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (!validUUID.test(deviceId)) {
    return res.status(400).json({
      error: "참여 정보를 확인할 수 없습니다."
    });
  }

  try {
    const result = redeem(deviceId);

    if (result.status === "used") {
      return res.status(409).json({
        error: "이미 참여한 기기입니다.",
        prize: result.prize || null
      });
    }

    return res.json({ prize: result.prize });

  } catch (error) {
    console.error(error);

    return res.status(500).json({
      error: "응모 처리 중 오류가 발생했습니다."
    });
  }
});

app.get("/api/admin/stats", requireAdmin, (req, res) => {
  const total = db.prepare(
    "SELECT COUNT(*) AS n FROM participants"
  ).get().n;

  const byPrize = db.prepare(`
    SELECT prize, COUNT(*) AS count
    FROM participants
    GROUP BY prize
  `).all();

  res.json({ total, byPrize });
});

app.get("/api/admin/participants", requireAdmin, (req, res) => {
  const rows = db.prepare(`
    SELECT id, prize, created_at
    FROM participants
    ORDER BY id DESC
  `).all();

  res.json(rows);
});

app.get("/api/admin/export", requireAdmin, (req, res) => {
  const rows = db.prepare(`
    SELECT id, prize, created_at
    FROM participants
    ORDER BY id DESC
  `).all();

  const csv = [
    "번호,당첨쿠폰,참여시각",
    ...rows.map(row =>
      [
        row.id,
        row.prize,
        row.created_at
      ].map(value =>
        `"${String(value).replace(/"/g, '""')}"`
      ).join(",")
    )
  ].join("\n");

  res.setHeader(
    "Content-Type",
    "text/csv; charset=utf-8"
  );

  res.setHeader(
    "Content-Disposition",
    'attachment; filename="bokjumeoni-results.csv"'
  );

  res.send("\uFEFF" + csv);
});

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Event app listening on ${PORT}`);
});

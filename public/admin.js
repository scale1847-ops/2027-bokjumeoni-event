
const keyInput = document.getElementById("key");
const dashboard = document.getElementById("dashboard");

async function api(url) {
  const r = await fetch(url, {
    headers: {
      "x-admin-key": keyInput.value
    }
  });

  const d = await r.json();

  if (!r.ok) {
    throw new Error(d.error || "요청 실패");
  }

  return d;
}

document.getElementById("load").onclick = async () => {
  try {
    const [stats, participants] = await Promise.all([
      api("/api/admin/stats"),
      api("/api/admin/participants")
    ]);

    dashboard.hidden = false;

    document.getElementById("stats").innerHTML = `
      <div class="stat">
        전체 참여자
        <b>${stats.total}명</b>
      </div>
    `;

    document.getElementById("prizes").innerHTML =
      stats.byPrize.map(x =>
        `<p>${x.prize}: <b>${x.count}개</b></p>`
      ).join("") || "아직 당첨 내역이 없습니다.";

    document.getElementById("rows").innerHTML =
      participants.map(x => `
        <tr>
          <td>${x.prize}</td>
          <td>${new Date(x.created_at).toLocaleString("ko-KR")}</td>
        </tr>
      `).join("");

  } catch (e) {
    alert(e.message);
  }
};

document.getElementById("csv").onclick = async e => {
  e.preventDefault();

  try {
    const r = await fetch("/api/admin/export", {
      headers: {
        "x-admin-key": keyInput.value
      }
    });

    if (!r.ok) {
      throw new Error("인증에 실패했습니다.");
    }

    const blob = await r.blob();
    const a = document.createElement("a");

    a.href = URL.createObjectURL(blob);
    a.download = "bokjumeoni-participants.csv";
    a.click();

    URL.revokeObjectURL(a.href);

  } catch (e) {
    alert(e.message);
  }
};

const input = document.getElementById("code");
const openBtn = document.getElementById("openBtn");
const pouch = document.getElementById("pouch");
const result = document.getElementById("result");
const hint = document.getElementById("hint");

input.addEventListener("input", () => {
  input.value = input.value.toUpperCase().replace(/[^A-F0-9]/g, "").slice(0, 8);
});
async function openPouch() {
  const code = input.value.trim();
  result.className = "result";
  result.textContent = "";
  if (!/^[A-F0-9]{8}$/.test(code)) {
    hint.textContent = "8자리 참여 코드를 정확히 입력해주세요.";
    input.focus(); return;
  }
  openBtn.disabled = true;
  pouch.classList.add("shake");
  hint.textContent = "두근두근… 복주머니를 열고 있어요!";
  try {
    const response = await fetch("/api/redeem", {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({code})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "오류가 발생했습니다.");
    result.innerHTML = `<small>축하합니다! 행운의 쿠폰에 당첨됐어요</small><strong>${data.prize}</strong><small>직원에게 이 화면을 보여주세요.</small>`;
    result.classList.add("show");
    hint.textContent = "오늘의 행운을 축하합니다!";
    input.disabled = true;
    pouch.disabled = true;
  } catch (e) {
    hint.textContent = e.message;
    openBtn.disabled = false;
  } finally {
    pouch.classList.remove("shake");
  }
}
openBtn.addEventListener("click", openPouch);
pouch.addEventListener("click", openPouch);
input.addEventListener("keydown", e => { if (e.key === "Enter") openPouch(); });

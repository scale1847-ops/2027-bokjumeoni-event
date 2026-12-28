
const openBtn = document.getElementById("openBtn");
const pouch = document.getElementById("pouch");
const result = document.getElementById("result");
const hint = document.getElementById("hint");

const DEVICE_KEY = "bokjumeoni_2027_device_id";
const RESULT_KEY = "bokjumeoni_2027_result";

function getDeviceId() {
  let id = localStorage.getItem(DEVICE_KEY);

  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }

  return id;
}

function showResult(prize) {
  result.replaceChildren();

  const title = document.createElement("small");
  title.textContent = "축하합니다! 행운의 쿠폰에 당첨됐어요";

  const prizeText = document.createElement("strong");
  prizeText.textContent = prize;

  const instruction = document.createElement("small");
  instruction.textContent = "직원에게 이 화면을 보여주세요.";

  result.append(title, prizeText, instruction);
  result.classList.add("show");

  openBtn.disabled = true;
  pouch.disabled = true;
}

function checkPreviousParticipation() {
  const saved = localStorage.getItem(RESULT_KEY);

  if (saved) {
    try {
      const data = JSON.parse(saved);

      if (data.prize) {
        showResult(data.prize);
        hint.textContent = "이미 참여한 기기입니다.";
        return true;
      }
    } catch (error) {
      localStorage.removeItem(RESULT_KEY);
    }
  }

  return false;
}

async function openPouch() {
  if (openBtn.disabled || pouch.disabled) return;

  if (checkPreviousParticipation()) return;

  openBtn.disabled = true;
  pouch.disabled = true;

  pouch.classList.add("shake");
  hint.textContent = "두근두근… 복주머니를 열고 있어요!";

  try {
    const response = await fetch("/api/redeem", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        deviceId: getDeviceId()
      })
    });

    const data = await response.json();

    if (response.status === 409) {
      if (data.prize) {
        localStorage.setItem(
          RESULT_KEY,
          JSON.stringify({ prize: data.prize })
        );
        showResult(data.prize);
      }

      hint.textContent = "이미 참여한 기기입니다.";
      return;
    }

    if (!response.ok) {
      throw new Error(data.error || "오류가 발생했습니다.");
    }

    localStorage.setItem(
      RESULT_KEY,
      JSON.stringify({ prize: data.prize })
    );

    showResult(data.prize);
    hint.textContent = "오늘의 행운을 축하합니다!";

  } catch (error) {
    hint.textContent = error.message;

    openBtn.disabled = false;
    pouch.disabled = false;

  } finally {
    pouch.classList.remove("shake");
  }
}

if (!checkPreviousParticipation()) {
  openBtn.addEventListener("click", openPouch);
  pouch.addEventListener("click", openPouch);
}

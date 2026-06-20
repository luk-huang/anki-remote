const statusPill = document.querySelector("#statusPill");
const deckName = document.querySelector("#deckName");
const authPanel = document.querySelector("#authPanel");
const pinInput = document.querySelector("#pinInput");
const savePinButton = document.querySelector("#savePinButton");
const cardFrame = document.querySelector("#cardFrame");
const cardId = document.querySelector("#cardId");
const reviewState = document.querySelector("#reviewState");
const message = document.querySelector("#message");

let pin = localStorage.getItem("ankiRemotePin") || "";
let status = null;

function setMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

function setBusy(isBusy) {
  document.body.classList.toggle("busy", isBusy);
}

function setStatus(text, mode) {
  statusPill.textContent = text;
  statusPill.dataset.mode = mode;
}

async function request(path, body = {}) {
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-anki-remote-pin": pin,
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error || `Request failed: ${response.status}`);
  }
  return payload;
}

function cardHtml(card) {
  if (!card || card.error) {
    return `<div class="empty-card">${escapeHtml(card?.error || "Start the deck to load a card.")}</div>`;
  }

  const html = card.answerShown ? card.answer || "" : card.question || "";
  return `
    <!doctype html>
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>
          body {
            margin: 0;
            min-height: 100vh;
            display: grid;
            place-items: center;
            box-sizing: border-box;
            padding: 20px;
            color: #151515;
            background: #ffffff;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          }
          .card {
            color: #151515 !important;
            background: #ffffff !important;
            font-size: 22px;
            line-height: 1.45;
          }
          small {
            color: #666666;
            font-size: 13px;
          }
        </style>
      </head>
      <body><div class="card">${html}</div></body>
    </html>
  `;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderCard(card) {
  cardFrame.srcdoc = cardHtml(card);
  cardId.textContent = card?.cardId ? String(card.cardId) : "None";
}

async function refreshStatus() {
  try {
    const response = await fetch("/api/status", { method: "POST" });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      throw new Error(payload.error || "Status failed");
    }

    status = payload;
    deckName.textContent = payload.deckName;
    reviewState.textContent = payload.reviewActive ? "Active" : "Inactive";
    authPanel.hidden = !payload.pinRequired || Boolean(pin);
    setStatus("Connected", "ok");
    setMessage(payload.pinRequired && !pin ? "Enter the server PIN to control Anki." : "Ready.");
    return payload;
  } catch (error) {
    setStatus("Offline", "error");
    reviewState.textContent = "Offline";
    setMessage(error.message, true);
    return null;
  }
}

async function run(label, path, body = {}) {
  setBusy(true);
  try {
    const payload = await request(path, body);
    if (payload.card) {
      renderCard(payload.card);
      reviewState.textContent = payload.card.error ? "Inactive" : "Active";
    }
    setStatus("Connected", "ok");
    setMessage(label);
  } catch (error) {
    if (error.message === "PIN required") {
      authPanel.hidden = false;
    }
    setStatus("Error", "error");
    setMessage(error.message, true);
  } finally {
    setBusy(false);
  }
}

savePinButton.addEventListener("click", async () => {
  pin = pinInput.value.trim();
  localStorage.setItem("ankiRemotePin", pin);
  authPanel.hidden = true;
  await run("PIN saved.", "/api/current");
});

pinInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    savePinButton.click();
  }
});

document.querySelector("#startButton").addEventListener("click", () => {
  run("Deck started.", "/api/start", { deckName: status?.deckName });
});

document.querySelector("#showButton").addEventListener("click", () => {
  run("Answer shown.", "/api/show-answer");
});

document.querySelector("#refreshButton").addEventListener("click", () => {
  run("Card refreshed.", "/api/current");
});

document.querySelector("#undoButton").addEventListener("click", () => {
  run("Undo sent.", "/api/undo");
});

document.querySelector("#seedButton").addEventListener("click", async () => {
  await run("Added more test cards.", "/api/seed");
  await run("Deck started.", "/api/start", { deckName: status?.deckName });
});

for (const button of document.querySelectorAll("[data-ease]")) {
  button.addEventListener("click", () => {
    run(`${button.textContent} sent.`, "/api/answer", { ease: Number(button.dataset.ease) });
  });
}

await refreshStatus();
if (pin || !status?.pinRequired) {
  await run("Current card loaded.", "/api/current");
}

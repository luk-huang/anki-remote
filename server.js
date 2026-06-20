import crypto from "node:crypto";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");

const PORT = Number(process.env.PORT || 3098);
const HOST = process.env.HOST || "0.0.0.0";
const ANKI_URL = process.env.ANKI_URL || "http://127.0.0.1:8765";
const DECK_NAME = process.env.ANKI_DECK || "Codex Remote Test";
const PIN =
  process.env.ANKI_REMOTE_NO_PIN === "1"
    ? ""
    : process.env.ANKI_REMOTE_PIN || crypto.randomInt(100000, 1000000).toString();
const answerStateByCard = new Map();

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

function json(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

async function anki(action, params = {}) {
  const response = await fetch(ANKI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, version: 6, params }),
  });

  if (!response.ok) {
    throw new Error(`AnkiConnect returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (payload.error) {
    throw new Error(payload.error);
  }

  return payload.result;
}

function requirePin(req, body) {
  if (!PIN) {
    return true;
  }

  const supplied = req.headers["x-anki-remote-pin"] || body.pin;
  return supplied === PIN;
}

function getLanUrls() {
  const urls = [];
  for (const details of Object.values(os.networkInterfaces())) {
    for (const item of details || []) {
      if (item.family === "IPv4" && !item.internal) {
        urls.push(`http://${item.address}:${PORT}`);
      }
    }
  }
  return urls;
}

async function seedTestDeck() {
  const runId = new Date().toISOString().replace(/[:.]/g, "-");
  const cards = [
    ["Silver compass", "A random navigation card for testing the remote."],
    ["Glass meadow", "A made-up field that helps verify card answers."],
    ["Signal ladder", "A fictional tool for climbing through radio bands."],
    ["Carbon moon", "A test answer about a dark round satellite."],
    ["Plum circuit", "A tiny board carrying a made-up fruit signal."],
    ["Paper aurora", "A folded sheet glowing in imaginary colors."],
  ];

  await anki("createDeck", { deck: DECK_NAME });
  const notes = cards.map(([front, back], index) => ({
    deckName: DECK_NAME,
    modelName: "Basic",
    fields: {
      Front: `${front}<br><small>Phone remote test ${runId} #${index + 1}</small>`,
      Back: `${back}<br><small>Created ${new Date().toLocaleString()}</small>`,
    },
    tags: ["codex-remote-test"],
    options: { allowDuplicate: false },
  }));

  const noteIds = (await anki("addNotes", { notes })).filter(Boolean);
  const cardIds = await anki("findCards", { query: "tag:codex-remote-test deck:Default" });
  if (cardIds.length) {
    await anki("changeDeck", { cards: cardIds, deck: DECK_NAME });
  }

  return { noteIds, movedCards: cardIds.length };
}

async function api(req, res) {
  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    json(res, 400, { ok: false, error: error.message });
    return;
  }

  if (req.url !== "/api/status" && !requirePin(req, body)) {
    json(res, 401, { ok: false, error: "PIN required" });
    return;
  }

  try {
    if (req.url === "/api/status") {
      const version = await anki("version");
      let reviewActive = false;
      try {
        reviewActive = Boolean(await anki("guiReviewActive"));
      } catch {
        reviewActive = false;
      }

      json(res, 200, {
        ok: true,
        ankiVersion: version,
        deckName: DECK_NAME,
        lanUrls: getLanUrls(),
        pinRequired: Boolean(PIN),
        reviewActive,
      });
      return;
    }

    if (req.url === "/api/start") {
      const result = await anki("guiDeckReview", { name: body.deckName || DECK_NAME });
      const card = normalizeCard(await waitForCurrentCard(), false);
      json(res, 200, { ok: true, result, card });
      return;
    }

    if (req.url === "/api/current") {
      json(res, 200, { ok: true, card: normalizeCard(await safeCurrentCard()) });
      return;
    }

    if (req.url === "/api/show-answer") {
      const result = await anki("guiShowAnswer");
      const card = normalizeCard(await safeCurrentCard(), true);
      json(res, 200, { ok: true, result, card });
      return;
    }

    if (req.url === "/api/answer") {
      const ease = Number(body.ease);
      if (![1, 2, 3, 4].includes(ease)) {
        json(res, 400, { ok: false, error: "ease must be 1, 2, 3, or 4" });
        return;
      }

      const result = await anki("guiAnswerCard", { ease });
      const card = normalizeCard(await safeCurrentCard(), false);
      json(res, 200, { ok: true, result, card });
      return;
    }

    if (req.url === "/api/undo") {
      const result = await anki("guiUndo");
      json(res, 200, { ok: true, result, card: normalizeCard(await safeCurrentCard()) });
      return;
    }

    if (req.url === "/api/seed") {
      const result = await seedTestDeck();
      json(res, 200, { ok: true, result });
      return;
    }

    json(res, 404, { ok: false, error: "Unknown API route" });
  } catch (error) {
    json(res, 500, { ok: false, error: error.message });
  }
}

async function safeCurrentCard() {
  try {
    return await anki("guiCurrentCard");
  } catch (error) {
    return { error: error.message };
  }
}

function normalizeCard(card, answerShownOverride) {
  if (!card || card.error || !card.cardId) {
    return card;
  }

  if (typeof answerShownOverride === "boolean") {
    answerStateByCard.set(card.cardId, answerShownOverride);
  }

  const fallbackAnswerShown = answerStateByCard.get(card.cardId) || false;
  const answerShown =
    typeof card.answerShown === "boolean" ? card.answerShown : fallbackAnswerShown;

  return {
    ...card,
    answerShown,
    reviewState: card.reviewState || (answerShown ? "answer" : "question"),
  };
}

async function waitForCurrentCard() {
  let last = null;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    last = await safeCurrentCard();
    if (!last.error) {
      return last;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return last;
}

async function serveStatic(req, res) {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const rawPath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const resolved = path.resolve(publicDir, `.${rawPath}`);

  if (!resolved.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved);
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = http.createServer((req, res) => {
  if ((req.url || "").startsWith("/api/")) {
    api(req, res);
    return;
  }

  serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`Anki remote listening on http://127.0.0.1:${PORT}`);
  for (const url of getLanUrls()) {
    console.log(`Phone URL: ${url}`);
  }
  if (PIN) {
    console.log(`PIN: ${PIN}`);
  } else {
    console.log("PIN disabled");
  }
});

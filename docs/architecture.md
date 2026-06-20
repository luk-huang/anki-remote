# Architecture

```text
Phone browser / PWA
  -> Anki Remote server on port 3098
  -> AnkiConnect on 127.0.0.1:8765
  -> Anki Desktop
```

The important security boundary is that AnkiConnect stays bound to localhost.
Only this small proxy server listens on the local network.

## Why Use A Proxy?

Direct browser calls to AnkiConnect are awkward for phones:

- AnkiConnect is usually bound to `127.0.0.1`.
- Browsers enforce CORS and private-network rules.
- Exposing AnkiConnect directly would expose broad Anki control APIs.

The proxy gives you a narrow phone UI, a PIN check, and a place to add stronger
authentication later.

## Main API Routes

- `POST /api/status`: checks AnkiConnect and returns deck/server status
- `POST /api/start`: opens the configured deck
- `POST /api/current`: returns the current card
- `POST /api/show-answer`: shows the current answer
- `POST /api/answer`: answers the current card with ease `1` through `4`
- `POST /api/undo`: triggers Anki undo
- `POST /api/seed`: creates a small test deck

All routes except `/api/status` require the PIN unless `ANKI_REMOTE_NO_PIN=1`
is set.

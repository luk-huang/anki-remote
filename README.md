# Anki Remote

A phone-friendly web remote for controlling Anki Desktop through
[AnkiConnect](https://github.com/FooSoft/anki-connect).

The phone connects to this small Node.js server. The server forwards commands
to AnkiConnect on `127.0.0.1:8765`, so AnkiConnect itself does not need to be
exposed to your network.

## Features

- Start a configured deck
- Show answer
- Answer with Again, Hard, Good, or Easy
- Undo the last Anki action
- Refresh the current card
- Add a small test deck for setup verification
- Works as a simple mobile web app/PWA

## Requirements

- Anki Desktop running on your computer
- The AnkiConnect add-on installed in Anki
- Node.js 18 or newer
- Your phone and computer on the same network, or a private network tool such
  as Tailscale

## Install AnkiConnect

1. Open Anki Desktop.
2. Go to `Tools` -> `Add-ons` -> `Get Add-ons`.
3. Enter the AnkiConnect add-on code: `2055492159`.
4. Restart Anki.
5. Confirm AnkiConnect is running:

```sh
curl -X POST http://127.0.0.1:8765 \
  -H 'Content-Type: application/json' \
  -d '{"action":"version","version":6}'
```

Expected response:

```json
{"result":6,"error":null}
```

## Run Locally

```sh
git clone https://github.com/luk-huang/anki-remote.git
cd anki-remote
npm start
```

The server prints URLs like:

```text
Anki remote listening on http://127.0.0.1:3098
Phone URL: http://192.168.1.23:3098
PIN: 123456
```

Open the `Phone URL` on your phone and enter the printed PIN.

## First Test

1. Keep Anki Desktop open.
2. Start this server with `npm start`.
3. Open the phone URL.
4. Enter the PIN.
5. Tap `Add Test Cards`.
6. Tap `Start Deck`.
7. Tap `Show Answer`.
8. Tap `Good`.

You should see the Anki Desktop window move to the next card.

## Configuration

Use environment variables to customize the server:

```sh
PORT=3098 \
HOST=0.0.0.0 \
ANKI_URL=http://127.0.0.1:8765 \
ANKI_DECK="Codex Remote Test" \
ANKI_REMOTE_PIN=123456 \
npm start
```

Variables:

- `PORT`: web server port. Default: `3098`
- `HOST`: web server bind address. Default: `0.0.0.0`
- `ANKI_URL`: AnkiConnect URL. Default: `http://127.0.0.1:8765`
- `ANKI_DECK`: deck opened by `Start Deck`. Default: `Codex Remote Test`
- `ANKI_REMOTE_PIN`: fixed PIN. Default: generated on startup
- `ANKI_REMOTE_NO_PIN=1`: disables PIN checks. Do not use on shared networks

## Access Away From Home

The local `192.168.x.x` or `172.x.x.x` URL only works on the same network.

Recommended: use Tailscale.

1. Install Tailscale on the computer running Anki.
2. Install Tailscale on your phone.
3. Sign into the same Tailscale account.
4. Start this server on the computer.
5. Open `http://<computer-tailscale-ip>:3098` on the phone.

The Tailscale IP usually starts with `100.`.

Public tunnel options such as Cloudflare Tunnel or ngrok can also work, but
add real authentication in front of this app. The built-in PIN is only a small
guardrail, not internet-grade access control.

## Security Notes

- Do not expose AnkiConnect port `8765` directly to the internet.
- Prefer Tailscale or another private network for remote access.
- If using a public tunnel, protect the app with Cloudflare Access, OAuth, or
  another real authentication layer.
- The web remote can answer cards and modify Anki scheduling state.
- Keep Anki Desktop running only when you intend to use the remote.

## Troubleshooting

### The phone cannot open the URL

- Make sure the phone and computer are on the same Wi-Fi.
- Check macOS Firewall and allow Node.js if prompted.
- Use the Wi-Fi IP printed by the server, not `127.0.0.1`.
- Some guest Wi-Fi networks block device-to-device traffic.

### AnkiConnect does not respond

- Make sure Anki Desktop is running.
- Restart Anki after installing AnkiConnect.
- Test `http://127.0.0.1:8765` with the `curl` command above.

### Start Deck does not visibly open the card in Anki

This app calls AnkiConnect's `guiDeckReview` action. Some Anki/AnkiConnect
versions may return success while leaving the desktop window on the deck
overview. If that happens, click `Study Now` in Anki once. The remote controls
will work once the reviewer is active.

The phone UI still shows the current card through AnkiConnect even when the
desktop window needs a manual nudge.

## Development

This project intentionally has no runtime dependencies. It uses Node's built-in
HTTP server and `fetch`.

```sh
node --check server.js
node --check public/app.js
```

## License

MIT

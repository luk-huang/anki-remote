# Remote Access

Use this when your phone is not on the same Wi-Fi as the computer running Anki.

## Recommended: Tailscale

Tailscale creates a private network between your devices.

1. Install Tailscale on the computer running Anki.
2. Install Tailscale on your phone.
3. Sign into the same account on both devices.
4. Start Anki Desktop.
5. Start Anki Remote:

```sh
npm start
```

6. Find the computer's Tailscale IP. It usually starts with `100.`.
7. Open this URL on the phone:

```text
http://<tailscale-ip>:3098
```

Do not use `127.0.0.1` on the phone. On the phone, `127.0.0.1` means the phone
itself, not the computer running Anki.

## Cloudflare Tunnel

Cloudflare Tunnel can publish the app behind an HTTPS URL. If you use it, put
Cloudflare Access or another real authentication layer in front of the app.

Do not rely on the built-in PIN alone for public internet access.

## ngrok

ngrok is useful for quick testing:

```sh
ngrok http 3098
```

Use this only for short-lived tests unless you add stronger authentication.

## Avoid Port Forwarding

Avoid router port forwarding for this project. It is easy to accidentally
expose Anki-related controls to the public internet.

Never forward AnkiConnect's `8765` port directly.

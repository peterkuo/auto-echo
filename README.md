# Auto Echo

Live site: [https://peterkuo.github.io/auto-echo/](https://peterkuo.github.io/auto-echo/) · Directory: [TaiOne Web Apps](https://peterkuo.github.io/webApps/)

A minimalist, cassette-waveform **hands-free voice repeater** for language shadowing, pronunciation checks, and reciting scripts. Tap **Start** once and speak naturally—voice activity detection (VAD) starts recording automatically when you cross the threshold line, plays your phrase back after a brief pause (default `1.0s`), and seamlessly overwrites it when you speak your next line.

> Currently marked **`v001 · Beta`** — core workflow, privacy guards, and offline packaging are complete; real-device acoustic fine-tuning (iOS Safari speaker/headphone cycles) is ongoing.

## Key features & audio guardrails

- **Hands-free echo loop:** Speak → pause (~1.0s, tunable `0.5s–2.5s`) → instant echo playback → speak again to overwrite.
- **Anti-feedback guard:** Mic VAD is **strictly locked off** during playback (`MIC MUTED · ECHO`), followed by a configurable cooldown (default `400ms`, tunable `250–800ms`) so speaker output never retriggers recording. Hardware echo cancellation is enabled by default; headphones give the cleanest sound.
- **Cross-platform audio format:** Automatically negotiates `audio/mp4` on iOS/iPadOS Safari and `audio/webm;codecs=opus` on desktop Chromium/Firefox/Edge.
- **Pure in-memory privacy:** Only the **most recent clip** lives in RAM as a temporary object URL (revoked on overwrite, clear, or page exit). Zero disk recording, zero IndexedDB, zero uploads, zero external runtime dependencies.
- **Keyboard shortcuts:** `Space` starts/stops listening, `R` replays the last phrase, `Esc` closes Help, and `Ctrl+S` / `⌘S` downloads the standalone offline HTML.

## Limitations

- Microphone access requires **HTTPS** or `localhost`. Opening `offline.html` directly via `file://` works for settings, help, and layout, though browsers may restrict microphone permissions on local files.
- On **iPhone / iPad**, the hardware silent switch, incoming calls, or switching apps may pause audio playback.
- Only **one** phrase is retained at a time by design.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/auto-echo/`. The request uses a fixed title and a random cache buster, excluding URL parameters, fragments, audio, and user actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for a new release when opened or reloaded. An installed Home Screen app keeps a separate copy—use **? → Check for updates and install** to upgrade it. Both modes can run offline after one online launch.

To save a fixed copy, press `Ctrl+S` / `⌘S` or open **? → Download offline HTML**. The saved file never updates itself even when online.

- **iPhone / iPad:** In Safari, tap **Share → Add to Home Screen → Add**.
- **Android:** In Chrome, open **⋮ → Install** or **Add to Home screen**.

Supports **18 languages** with automatic detection from the browser’s primary language (falling back to English). Only UI preferences (`language`, `thresholdDb`, `silenceSec`, `playbackRate`, `cooldownMs`, `maxClipSec`, `echoCancel`) are saved locally in `localStorage`.

## Version history

Open **?** and expand **Version history** while online to open or download earlier releases in isolated storage.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). To publish after review on clean `main` with confirmed `origin`:

```sh
node tools/publish.mjs
```

## Author and license

I write under the pen name **TaiOne**, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)

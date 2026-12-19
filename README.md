# OpenCareerOS

Open-source, local-first career operating system. You maintain one structured
knowledge base of career facts — positions, education, skills, projects,
certificates, achievements — and build any number of CV versions from it. CVs
reference facts and store their own overrides; they never modify the facts.
Data stays on your device.

MIT licensed. Arabic and English, with proper RTL and LTR layout.

## Principles

- **You own your data.** It lives in a SQLite database on your device, with no
  account and no server copy. JSON export/import keeps you portable.
- **Privacy first.** Nothing about your career is sent anywhere by default.
  There is no telemetry containing career data.
- **Truth over embellishment.** The knowledge base holds facts. AI, when it
  arrives, may tailor wording but must never invent a fact; every claim links
  back to something you actually recorded.
- **Provider choice.** AI is optional and bring-your-own-key (BYOK). You pick
  the provider, and keys are kept in the OS keychain.
- **Works offline.** Core features — facts, CV building, PDF export, job
  tracking — need no network.

## Status

Early releases. The desktop app (Windows, Linux) is built from this
repo and published on
[GitHub Releases](https://github.com/AbdullahMQarni/OpenCareerOS/releases).
An Android project is generated under `app/src-tauri/gen/android` (debug APK
builds from source, see below); iOS is not started.

## Install

Download the Windows (`.msi` / `.exe`) or Linux (`.deb` / `.rpm` / `.AppImage`)
installer from GitHub Releases. There is no macOS build for now; it can be
added if people ask (open an issue). The app only checks for
updates when you press the update button in Settings. Android: build from
source (below).

## Stack

From [docs/decisions/0001-stack.md](docs/decisions/0001-stack.md):

- **Shell:** Tauri 2 with React + TypeScript + Vite — Windows, macOS, Linux,
  Android, iOS.
- **Core:** an independent Rust domain crate, not coupled to Tauri.
- **Database:** `rusqlite` (bundled) with `rusqlite_migration`; SQL lives in
  Rust behind typed commands.
- **PDF:** embedded `typst` + `typst-pdf`, previewed via `typst-render` /
  `typst-svg`, with bundled fonts.
- **UI:** Mantine (`core`, `form`, `hooks`) plus `DirectionProvider`.

Data model notes: UUIDv7 primary keys with `updated_at` and `deleted_at`
tombstones from day one (for future sync), CV item overrides stored as a
partial patch, immutable CV snapshots on submitted applications, and claims that
can cite multiple facts.

## Roadmap

CV templates, including how to add your own `.typ` file, are described in
[docs/templates.md](docs/templates.md).

The MVP order that the project follows:

1. Spike: verify Typst PDF and Android build assumptions.
2. Scaffold the app and schema.
3. Minimal facts editor.
4. One CV template plus PDF export.
5. JSON export/import.
6. Minimal job tracker (company, role, URL, status, dates, next action, CV
   snapshot).
7. Richer knowledge base, more templates, mobile polish.
8. AI tailoring (BYOK), with every claim tied to an existing fact.

## AI assistant

The Assistant page is an optional, bring-your-own-key agent (OpenAI, Local
LM Studio/Ollama, or any custom OpenAI-compatible endpoint) that answers from
your recorded facts and can act through a small registry of tools. Every write
asks for confirmation, new facts arrive as drafts in the Inbox, CV claims are
validated against cited facts and reviewed one by one, and every action is
audited and undoable where possible. Keys stay in the OS keychain on desktop;
only what you choose (or a tool reads for a turn) is sent to the provider you
configured.

- User guide: [docs/assistant.md](docs/assistant.md) (English) ·
  [docs/assistant.ar.md](docs/assistant.ar.md) (العربية)
- Developer guide: [docs/agent-tools.md](docs/agent-tools.md) — adding tools,
  playbooks, and skill files

## Build from source

Install Rust stable (with `rustfmt` and `clippy`) and Node.js 24 or newer.
Platform prerequisites are listed in the [Tauri guide](https://v2.tauri.app/start/prerequisites/):

- **Windows:** MSVC Build Tools with the Desktop development with C++ workload
  and WebView2 Runtime.
- **Linux (Ubuntu/Debian):** `libwebkit2gtk-4.1-dev`,
  `libayatana-appindicator3-dev`, `librsvg2-dev`, `patchelf`, `build-essential`,
  `libssl-dev`, `libxdo-dev`.
- **macOS:** Xcode Command Line Tools.

From a fresh clone:

```sh
cd app
npm ci
npm run tauri dev
```

On first launch, the app creates an empty SQLite database in the OS app data directory under
`io.github.opencareeros.app/opencareeros.db`. `career-core` applies migrations
on startup. The About area shows the actual path and schema version. Arabic
and English are available from the header; the language preference is saved
on the device.

Build a desktop debug binary without bundling:

```sh
cd app
npm run tauri build -- --debug --no-bundle
```

Validation (the same gates CI runs). Build the frontend first: cargo compiles
`app/src-tauri`, which embeds `app/dist`.

```sh
cd app
npm ci
npm run build
cd ..
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
cd app
npm run lint
npm run format:check
npm run typecheck
npm test
```

Rust artifacts and the desktop binary are in the root `target/` directory
(`target/debug/opencareeros`). `npm run tauri build` writes installers to
`target/release/bundle/`; because `createUpdaterArtifacts` is on, a full
bundle needs the updater signing key in `TAURI_SIGNING_PRIVATE_KEY` — use
`--no-bundle` locally instead.

### Android (debug APK)

Needs the Android SDK (`ANDROID_HOME`), the NDK (`NDK_HOME`, e.g.
`.../ndk/30.0.16248370`), JDK 17 and the Rust target
`aarch64-linux-android` (`rustup target add aarch64-linux-android`). From `app/`:

```sh
npm run tauri android build -- --apk --debug --target aarch64
```

The APK lands under `app/src-tauri/gen/android/app/build/outputs/apk/`.
The updater and process plugins are desktop-only; their permissions live in
`app/src-tauri/capabilities/desktop.json`. iOS needs macOS and Xcode and has no
project yet.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Security reports go through
[SECURITY.md](SECURITY.md), not public issues.

## License

[MIT](LICENSE) — copyright 2026 OpenCareerOS contributors.

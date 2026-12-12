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

Pre-alpha. There is no app to install yet. Two feasibility spikes are in
progress under `spikes/`:

- `spikes/typst-pdf/` — Arabic text extraction from Typst-generated PDFs.
- `spikes/tauri-android/` — Android build on Windows.

The stack below is provisional until the spikes pass.

## Planned stack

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

## Build from source

Not yet. There is no application scaffold, so there is nothing to build. See
the spike directories under `spikes/` for their current state and notes.

Once the app exists, expect to need:

- Rust stable (via `rustup`)
- Node.js 24 or newer
- **Windows:** MSVC Build Tools with the C++ workload
- **Android:** Android SDK and NDK
- **iOS:** macOS with Xcode (iOS builds cannot be produced on Windows or
  Linux)

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Security reports go through
[SECURITY.md](SECURITY.md), not public issues.

## License

[MIT](LICENSE) — copyright 2026 OpenCareerOS contributors.

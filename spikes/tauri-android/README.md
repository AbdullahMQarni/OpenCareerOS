# Spike: Tauri 2 + rusqlite on Android and Windows

Mobile gate from `docs/decisions/0001-stack.md`. Throwaway code: one input, two Tauri commands (`add_fact`, `list_facts`), `rusqlite` 0.43 (`bundled`) + `rusqlite_migration` 2.9, one migration with FK-linked `facts` / `cv_items`.

Scaffolded by Antigravity (Gemini 4 Hydrogen Medium); builds finished and verified by Claude on 2026-12-12.

## Versions

tauri 2.13.0 · @tauri-apps/cli ^2 · rusqlite 0.43.0 · rusqlite_migration 2.9.0 · NDK 30.0.16248370 · JDK 17 · Gradle 9.9.2

## Results

| Gate | Result |
|---|---|
| Windows desktop `npm run tauri build -- --debug --no-bundle` | PASS — app launches, creates `%APPDATA%\com.opencareeros.spike\spike.db` with migration applied |
| `npm run tauri android init` | PASS |
| `npm run tauri android build -- --apk --debug --target aarch64` | PASS — `app-universal-debug.apk`, 145 MB (debug, unstripped), cold build 13.6 min |
| Runs on a real device / emulator | NOT TESTED — no device or AVD available |

## Gotchas

- Set `NDK_HOME` to the NDK folder before Android commands.
- Run builds from a normal shell. Inside the Antigravity/Codex sandboxes MSVC `link.exe` failed (`0xc0000142`) and NDK clang resolved its sysroot through a virtualized path (`<sys/types.h>` not found). Outside the sandbox both work.
- Release builds need signing and should be checked for Android 16 KB page-size compatibility.

## Run

```
npm install
npm run tauri dev                 # desktop
npm run tauri android build -- --apk --debug --target aarch64
```

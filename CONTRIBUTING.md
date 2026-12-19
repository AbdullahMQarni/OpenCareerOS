# Contributing

Contributions are welcome — read this whole file first. Setup and build steps
are in the [README](README.md#build-from-source); template authoring is in
[docs/templates.md](docs/templates.md).

## Start with an issue

Open an issue (or comment on an existing one) before writing code. Describe the
problem, the proposed change, and its scope. Unagreed PRs may be closed.

## Small pull requests

Keep PRs focused on one thing. A PR that touches unrelated files or mixes a
refactor with a behavior change is hard to review and will be asked to split.

## Commit messages

Use Conventional Commits: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`,
`chore:`. Subject line in imperative mood, under ~72 characters. Explain the
"why" in the body when it is not obvious.

## Gates before a PR

Branch from `main` and open the PR against `main`. CI must be green; run the
same gates locally first (build the frontend once so cargo can embed it):

```sh
cd app && npm ci && npm run build && cd ..
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
cd app && npm run lint && npm run format:check && npm run typecheck && npm test
```

Requires Rust stable (`rustfmt`, `clippy`) and Node.js 24+.

## Releases (maintainers)

A release bumps the version in all of: `app/package.json`,
`app/package-lock.json` (two entries), `app/src-tauri/tauri.conf.json`,
`app/src-tauri/Cargo.toml` and the `opencareeros` entry in `Cargo.lock`. Commit
`chore(release): vX.Y.Z — <what>`, tag `vX.Y.Z`, push `main` and the tag;
`release.yml` builds the Windows and Linux installers and the signed updater
manifest (`latest.json`); macOS is not built. It needs the repo secrets `TAURI_SIGNING_PRIVATE_KEY` and
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

## Arabic and RTL

Arabic + English with correct RTL/LTR behavior is a first-class requirement.
Any UI change must be checked in both directions; a PR that breaks RTL layout
will not be merged.

## AI features: truth over embellishment

Any AI feature must never invent facts. AI may rephrase, select, and tailor
content, but every claim must trace back to an existing fact in the user's
knowledge base. A feature that can produce an unsupported claim is not
acceptable.

## Security

Do not open public issues for vulnerabilities — see [SECURITY.md](SECURITY.md).

## License

By contributing you agree that your contribution is licensed under the
[MIT License](LICENSE).

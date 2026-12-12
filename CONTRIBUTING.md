# Contributing

OpenCareerOS is pre-alpha: only feasibility spikes exist and there is no app to
build yet. Contributions are still welcome — read this whole file first.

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

The real gates (lint, typecheck, tests, builds) will be documented here once
the app scaffold exists. Until then, a spike PR must at least state how it was
verified.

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

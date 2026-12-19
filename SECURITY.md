# Security Policy

## Reporting a vulnerability

Report vulnerabilities privately through GitHub on this repository, using
**Security Advisories** (Security tab → "Report a vulnerability", also known as
private vulnerability reporting). Do not open a public issue for a security
problem, and do not include exploit details in a public discussion.

There is no security email address. GitHub private reporting is the only
channel.

What to include: affected area, steps to reproduce, impact, and any suggested
fix. You will get an acknowledgement when the report is reviewed; this is a
volunteer project, so no response time is promised.

## Data model and privacy

OpenCareerOS is local-first. Your career data is yours:

- All data is stored in a SQLite database on the device
  (`opencareeros.db` in the OS app-data folder under
  `io.github.opencareeros.app`; the Settings page shows the exact path). There
  is no account and no server-side copy of your data.
- The only network request the app makes today is the update check and
  download from GitHub Releases, and only when you press the update button. No
  career data is sent.
- When AI features arrive, they are optional and use your own provider API keys
  (BYOK). API keys are stored in the OS keychain, never in plain files.
- No telemetry containing career data is collected or sent. Career facts,
  CVs, and job applications stay on the device.

## Supported versions

Only the latest release is supported. Fixes ship as a new release.

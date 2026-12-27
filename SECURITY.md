# Security

## What nowa stores, and where

nowa keeps everything on your computer, in `~/.config/nowa/`:

| File | Contents | Permissions |
| --- | --- | --- |
| `config.json` | Your Google OAuth Client ID and Client Secret | `600` (only you can read it) |
| `tokens.json` | Your Google access and refresh tokens | `600` |
| `prefs.json` | TUI theme, active calendar and calendar source | `600` |

The files are plain JSON, not encrypted. Anyone who can read your home directory
as your user can use the tokens to access your Google Calendar.

nowa only talks to Google (`accounts.google.com`, `oauth2.googleapis.com`,
`www.googleapis.com`). It has no analytics, telemetry or servers of its own.

With the Mac Calendar, a small helper app reads and changes your events on your
computer. It exchanges them with nowa through temporary files that only you can
read and that are deleted right away. Once you allow access, other programs you run can also start
the helper and read or change your events. To take access away, open System Settings >
Privacy & Security > Calendars.

To remove everything nowa stored:

```bash
nowa reset
```

To also revoke nowa's access on Google's side, remove it at
https://myaccount.google.com/permissions.

## Reporting a vulnerability

Please do not open a public issue for security problems.

Use GitHub's private reporting instead: on the repository page, open
**Security → Report a vulnerability**. Include steps to reproduce and the nowa
version (`nowa --version`).

You should get a reply within 7 days.

# Changelog

All notable changes to nowa are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and nowa uses
[Semantic Versioning](https://semver.org/).

## [2.1.1] - 2026-12-28

### Fixed

- `nowa login` now says what to do when Google shows "Access blocked": click
  Publish app in your Google Cloud project. `nowa setup` marks that step as
  required.

## [2.1.0] - 2026-12-27

### Added

- On macOS 14 or newer, nowa works straight with the Mac's Calendar app, with no
  Google setup: click Allow Full Access once. You can see, add, edit and delete
  events in every account there (iCloud, Google, Outlook). Meet links and guest
  invites still need Google.
- `nowa source mac` and `nowa source google` choose where events come from.
  People who already set up Google stay on Google.

## [2.0.1] - 2026-12-18

### Fixed

- `nowa add "coffee with Maya tomorrow 4pm"` and `nowa meet "design sync friday
  11am"` now read the date, time and place from the title. Before, they created
  the event today at 9:00 AM (or right away, for `meet`) and kept the time in
  the title.
- nowa starts about four times faster (0.4 s instead of 1.7 s for most
  commands): the Google API client, the banner library and date-fns load only
  what is needed.
- `nowa setup` lists every step a new user needs, including enabling the Google
  Calendar API and the "unverified app" screen at login, and opens the Calendar
  API page.

## [2.0.0] - 2026-12-18

### Breaking changes

- Removed the NVIDIA AI parser: the `--ai` flag, the `nowa ai` command and the
  NVIDIA key question in `nowa setup`. Plain-English requests (`nowa "lunch
  tomorrow 1pm"`, `nowa parse`) use the built-in parser, which needs no network.
- `add`, `edit`, `delete`, `meet` and `reset` now ask for confirmation. When no
  terminal is attached (scripts, CI) they stop with an error unless you pass
  `--yes`.
- A duration without a unit (`--duration 2`) is now an error. Write `2h` or `2m`.
- Plain-English requests that start with "cancel", "remove", "move", "change"
  and similar words only act on an existing event when one matches. Otherwise
  they create a new event.
- Removed the `gcal` npm script.

### Added

- Short event IDs in lists work with `nowa edit <id>` and `nowa delete <id>`.
- `--calendar` accepts a calendar name as well as an ID, on every command.
- All-day events are shown as "All day" and stay all-day when edited.
- Event previews before saving, with a warning when the time is in the past.
- `nowa status` checks that your Google login still works.
- The TUI remembers your theme and active calendar.
- Login times out after 5 minutes instead of waiting forever.

### Fixed

- Dates like `2026-08-15` were read as UTC and could land at the wrong time.
- `1h30m` was read as 1 minute.
- "tomorrow at 3pm", "next friday 3pm" and "dec 20 3pm" were rejected.
- "Friday" on a Friday meant next week.
- The plain-English parser dropped numbers, never found locations and left
  email addresses in the title.
- Ctrl+C in the TUI exited the app instead of going back to the menu.
- Tables broke on narrow terminals and on titles with emoji.

### Security

- Removed a hard-coded API key from the source.
- Client Secret is typed hidden in `nowa setup`.
- Error pages shown in the browser during login escape their content.

## [1.1.0]

- Rebranded the CLI from `gcal` to `nowa`, improved setup and login.

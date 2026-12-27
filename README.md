<h1 align="center">
  <a href="https://nowa-silk.vercel.app"><img src="https://raw.githubusercontent.com/ashikpy/nowa/main/docs/logo.png" alt="nowa" width="600"></a>
</h1>

<p align="center">
  <b>Your calendar in your terminal.</b><br>
  Type what you mean in plain English, and nowa books it.
</p>

<p align="center">
  <a href="https://nowa-silk.vercel.app/#mac"><img src="https://img.shields.io/badge/Mac_Calendar-no_setup-black?logo=apple" alt="Mac Calendar: no setup"></a>
  <a href="#oauth-20-configuration"><img src="https://img.shields.io/badge/Google_Calendar-supported-4285F4?logo=googlecalendar&logoColor=white" alt="Google Calendar: supported"></a>
  <a href="https://www.npmjs.com/package/@ashikpy/nowa"><img src="https://img.shields.io/npm/v/@ashikpy/nowa?logo=npm" alt="npm version"></a>
  <a href="https://github.com/ashikpy/nowa/actions/workflows/ci.yml"><img src="https://github.com/ashikpy/nowa/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://nowa-silk.vercel.app">Website</a> ·
  <a href="#installation">Install</a> ·
  <a href="#commands--usage">Commands</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

On a Mac there is nothing to set up: nowa works with the Calendar app you already have. On Linux, or for Google Meet links and guest invites, connect Google Calendar.

![nowa demo: listing today's events, adding an event in plain English, creating a Google Meet and rescheduling](https://raw.githubusercontent.com/ashikpy/nowa/main/docs/demo.gif)

```bash
npm install -g @ashikpy/nowa
nowa today        # on a Mac, click Allow Full Access once
nowa add "lunch with Sam friday 1pm at Cafe Rio"
```

## Features

- **No setup on a Mac**: works with every account in your Calendar app (iCloud, Google, Outlook). Needs macOS 14 or newer.
- **Plain English**: `nowa "move lunch with Sam to 2pm"`, `nowa add "dentist tuesday 4pm"`. Parsing runs on your computer: no AI service and no API key.
- **Google Meet**: `nowa meet "design sync friday 11am" --email sam@example.com` creates the Meet link and sends the invites (needs Google Calendar).
- **Today and upcoming**: events grouped by day, with short IDs you can pass to `edit` and `delete`.
- **Interactive dashboard**: `nowa tui` for a menu-driven view with search and themes.
- **Several calendars**: `--calendar Work` on any command; `nowa calendars` lists them.
- **Private**: on a Mac, nowa reads your calendar on your computer. With Google, it talks only to Google, with your own OAuth client. No servers, analytics or telemetry.

## Installation

Requires **Node.js 18.18 or newer**. Tested on macOS and Linux.

### For End-Users (Global Installation)

Install directly from NPM without cloning the repo:

```bash
npm install -g @ashikpy/nowa
```

Or run directly without installing:

```bash
npx @ashikpy/nowa today
```

### For Contributors (Clone & Build)

```bash
# Clone the repository
git clone https://github.com/ashikpy/nowa.git
cd nowa

# Install dependencies
npm install

# Build the project
npm run build

# Link binary globally
npm link
```

## Which calendar nowa uses

| | Mac Calendar | Google Calendar |
| --- | --- | --- |
| Setup | Click Allow Full Access once | About 10 minutes, once |
| Works on | macOS 14 or newer | macOS and Linux |
| See, add, edit, delete events | Yes | Yes |
| Google Meet links and guest invites | No | Yes |

## Mac Calendar (no setup)

<img src="https://raw.githubusercontent.com/ashikpy/nowa/main/docs/apple-calendar.png" alt="Apple Calendar app icon" width="96" align="right">

On macOS 14 or newer, nowa can use your Mac's Calendar app directly,
with every account there (iCloud, Google, Outlook). Run `nowa today` and click
**Allow Full Access** once.

You can see, add, edit and delete events. New events go to the default calendar set
in the Calendar app, or to the one you name with `--calendar`. Changing a repeating
event changes only that one date. Meet links and guest invites need Google,
described below.

nowa uses Google if you have set it up, and the Mac Calendar if not. To choose yourself:

```bash
nowa source mac
nowa source google
```

By default you see events from all calendars. Use `--calendar <name>` for one.

If you clicked Don't Allow by mistake, turn nowa on in **System Settings > Privacy &
Security > Calendars**. macOS may ask again after an update that changes nowa's
calendar helper.

## OAuth 2.0 Configuration

Only needed for Google Calendar. `nowa` connects directly to your account using Google's official OAuth 2.0 API.

### How to Get Your Free Google OAuth Credentials (about 10 minutes, once)

nowa does not come with a shared Google login. You create your own free OAuth client in Google Cloud, so your calendar data goes only between your computer and Google. Here is how, step by step:

#### Step 1: Create a Google Cloud Project
1. Go to [console.cloud.google.com](https://console.cloud.google.com/) and sign in with your Google account.
2. Click the project selector dropdown at the top navigation bar → click **New Project**.
3. Name your project `nowa` and click **Create**.

#### Step 2: Enable the Google Calendar API
1. In the top search bar, search for **Google Calendar API**.
2. Click on **Google Calendar API** from the results → click the blue **ENABLE** button.

#### Step 3: Configure the OAuth Consent Screen
1. On the left sidebar, go to **APIs & Services > OAuth consent screen** (or **Google Auth Platform**).
2. Select **External** and click **Create**.
3. Fill in **App name** (`nowa`) and your email for **User support email** and **Developer contact info**. Click **Save and Continue**.
4. Skip the **Scopes** page by clicking **Save and Continue**.
5. Skip the **Test users** page by clicking **Save and Continue**.
6. Back on the consent screen (or **Audience**) page, click **Publish app** and confirm.
   - You do not need Google's verification for personal use. When you log in, Google shows an "unverified app" warning once: click **Advanced → Go to nowa**.
   - If you leave the app in **Testing** instead, you must add your email under **Test users**, and Google logs you out every 7 days.

#### Step 4: Create Desktop OAuth Credentials
1. On the left sidebar, go to **APIs & Services > Credentials**.
2. Click **+ CREATE CREDENTIALS** at the top → select **OAuth client ID**.
3. Set **Application type** to **Desktop app**.
4. Name it `nowa-desktop` and click **Create**.
5. Copy your **Client ID** and **Client Secret**.

#### Step 5: Save Credentials to `nowa`
Run the interactive setup wizard in your terminal:

```bash
nowa setup
```

Or manually save your credentials in `~/.config/nowa/config.json`:

```json
{
  "clientId": "YOUR_CLIENT_ID.apps.googleusercontent.com",
  "clientSecret": "YOUR_CLIENT_SECRET"
}
```

## Authentication

Connect your Google account via browser-based OAuth 2.0:

```bash
nowa login
```

Tokens are stored securely at `~/.config/nowa/tokens.json` (`0600` permissions).

To disconnect your session:

```bash
nowa logout
```

### Avoid weekly re-login

If nowa asks you to log in again about every 7 days, your OAuth app is still in **Testing** mode. Google expires refresh tokens for Testing-mode apps after 7 days.

To fix it:

1. Open Google Cloud Console → **APIs & Services → OAuth consent screen**.
2. Click **Publish app** and confirm. A personal-use app does not need Google verification; you will see an "unverified app" warning once when you log in.
3. Run `nowa login --force` to get a new, long-lived token.

## Commands & Usage

### 1. Setup, Health & Reset
```bash
# Interactive setup wizard to configure Google OAuth Client ID & Secret
nowa setup

# Check configuration health & account login status
nowa status

# Choose where events come from
nowa source mac
nowa source google

# Factory reset all local config & tokens
nowa reset
```

### 2. Natural Language Scheduling & Google Meet
```bash
# Direct natural language string with multiple email recipients
nowa "make a meet with ash at 9:00 today" --email "user1@gmail.com user2@gmail.com"

# Plain-English parsing runs locally, no API key needed
nowa "read book tomorrow 8pm"

# Subcommand alias for local parsing
nowa parse "Team sync tomorrow 3pm to 4:30pm in Room 4B" -y
```

### 3. Google Meet Auto-Creation
```bash
# Using --meet flag with recipient email
nowa --meet "teammate@example.com"

# Dedicated meet command
nowa meet user@example.com "Quick Sync Call"
```

### 4. Interactive Terminal UI (TUI) Dashboard
```bash
# Launch interactive dashboard
nowa tui

# Or with --tui flag
nowa --tui
```

### 5. Today's & Upcoming Events
```bash
# Today's timeline
nowa today

# Upcoming events
nowa upcoming
nowa upcoming --days 14
```

### 6. Add Events
```bash
# Date, time and place are read from the title
nowa add "coffee with Maya tomorrow 4pm at Blue Tokai"

# Add event with Google Meet link & multiple recipient emails
nowa add "Team Sync" --at "tomorrow 3pm" --duration 1h --meet --email "user1@gmail.com user2@gmail.com"

# Bypass confirmation prompt (-y / --yes)
nowa add "Weekly Standup" --date tomorrow --time 09:00 -y
```

### 7. Edit & Delete Events
```bash
# Edit using flags
nowa edit <event-id> --title "Updated Standup" --time 09:30 --yes

# Delete event
nowa delete <event-id> --yes
```

### 8. Search & List Calendars
```bash
# Search events
nowa search "meeting"

# List calendars
nowa calendars
```

### 9. Display ASCII Banner Logo
```bash
nowa banner
```

## Architecture

```text
CLI commands (Commander) & TUI (Inquirer / oh-my-logo)
     ↓
Calendar Service (MacCalendarService or GoogleCalendarService)
     ↓                               ↓
NowaHelper.app (Swift, EventKit)     GoogleCalendarClient & GoogleAuthManager
     ↓                               ↓
Mac Calendar                         Google Calendar API v3
```

- `src/commands/`: CLI command definitions (`setup`, `status`, `source`, `reset`, `today`, `upcoming`, `add`, `meet`, `natural` (`parse`), `tui`, `edit`, `delete`, `search`, `calendars`, `login`, `logout`).
- `src/google/`: Google OAuth 2.0 authorization manager and API v3 client wrapper.
- `src/mac/`: Starts the Mac Calendar helper app. Its Swift source is in `native/mac-helper/`, the built app in `mac/`.
- `src/services/`: Modular `CalendarService` interface with a Mac and a Google implementation.
- `src/ui/`: Terminal formatters, `oh-my-logo` banner styling, error handlers, and interactive prompts.
- `src/utils/`: Natural date parsing, duration, and email validation utilities.

## Privacy

nowa runs entirely on your computer. With the Mac Calendar it makes no network requests itself; with Google Calendar it talks only to Google. It has no servers, analytics or telemetry. Your Google OAuth credentials and login tokens are stored in `~/.config/nowa/` and are readable only by your user. See [SECURITY.md](SECURITY.md) for details.

## Uninstall

```bash
# Remove saved credentials, tokens and settings
nowa reset

# Remove the CLI
npm rm -g @ashikpy/nowa
```

If you used the Mac Calendar, turn nowa off in System Settings > Privacy & Security > Calendars. To also revoke nowa's access to your Google account, remove it at [myaccount.google.com/permissions](https://myaccount.google.com/permissions).

## Contributing

We welcome contributions of all kinds! Check out our beginner-friendly [Contributing Guide](CONTRIBUTING.md) to get started step-by-step.

## License

[MIT](LICENSE)

# nowa

Manage Google Calendar directly from your terminal.

`nowa` is a fast, responsive command-line client and interactive TUI built with Node.js, TypeScript, Commander, `oh-my-logo` ASCII styling, and the official Google Calendar API.

## Features

- 📹 **Google Meet Auto-Creation & Multi-Recipient Invites**: Auto-generate Google Meet links and send simultaneous email invitations (`--meet`, `--email "user1@gmail.com user2@gmail.com"`).
- ⚡ **Direct Natural Language Scheduling**: Pass prompt strings directly like `nowa "make meeting at 9:00 today"` (Instant 0ms local execution via `chrono-node`).
- 🖥️ **Interactive TUI Dashboard**: Launch an interactive terminal dashboard using `nowa tui` or `nowa --tui`.
- 🤖 **Cloud AI Event Creation**: Use `--ai` powered by NVIDIA NIM API (`meta/llama-3.1-70b-instruct`) for neural language parsing.
- ⚙️ **Interactive Setup & Diagnostics**: Guided setup wizard (`nowa setup`), system health check (`nowa status`), and factory reset (`nowa reset`).
- 🔐 **OAuth 2.0 Authentication**: Direct & secure authentication with Google.
- 📅 **List Today & Upcoming Events**: View `today` or `upcoming` events grouped by day.
- ➕ **Add & Meet Commands**: Flexible command flags (`--date`, `--time`, `--duration`, `--at`, `--email`, `--meet`) or interactive prompts.
- ✏️ **Edit & Delete Events**: Modify or remove events cleanly using event IDs.
- 🔍 **Search**: Search across events by keyword or title.
- 🗓️ **Calendars List**: View all available Google Calendars for your account.

## Installation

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
git clone https://github.com/jessicacharlet/nowa.git
cd nowa

# Install dependencies
npm install

# Build the project
npm run build

# Link binary globally
npm link
```

## OAuth 2.0 Configuration

`nowa` connects directly to your Google Calendar account using Google's official OAuth 2.0 API. 

### How to Get Your Free Google OAuth Credentials (30-Second Setup)

To use `nowa`, you need a **Client ID** and **Client Secret** from Google Cloud Console. Here is how to get them step-by-step:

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
5. On the **Test users** page, click **+ ADD USERS**, type your personal `@gmail.com` email address, and click **Add**. *(This grants your account permission to log in).* Click **Save and Continue**.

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

## NVIDIA NIM API Key Configuration (`.env`)

`nowa` supports AI natural language event creation powered by NVIDIA NIM (`meta/llama-3.1-70b-instruct`).

### How to Get Your Free NVIDIA API Key (3-Minute Setup)

1. **Sign In / Register:** Go to [build.nvidia.com](https://build.nvidia.com) and sign in with your NVIDIA account.
2. **Generate Key:** Navigate to [build.nvidia.com/settings/api-keys](https://build.nvidia.com/settings/api-keys) and click **Get API Key** / **Generate API Key**.
3. **Copy Key:** Copy your key starting with `nvapi-`.

### Setting Up `.env`

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env
```

Add your API key inside `.env`:

```env
NVIDIA_API_KEY=nvapi-your-key-here
```

You can also save `"nvidiaApiKey"` inside `~/.config/nowa/config.json` via `nowa setup`.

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

## Commands & Usage

### 1. Setup, Health & Reset
```bash
# Interactive setup wizard to configure Google OAuth Client ID & Secret
nowa setup

# Check configuration health & account login status
nowa status

# Factory reset all local config & tokens
nowa reset
```

### 2. Natural Language Scheduling & Google Meet
```bash
# Direct natural language string with multiple email recipients
nowa "make a meet with ash at 9:00 today" --email "user1@gmail.com user2@gmail.com"

# Instant local natural language parsing (no API key required)
nowa "read book tomorrow 8pm"

# Subcommand alias for local parsing
nowa parse "Team sync tomorrow 3pm to 4:30pm in Room 4B" -y
```

### 3. Cloud LLM AI Parsing (NVIDIA NIM Llama 3.1 70B)
```bash
# Top-level --ai option (requires NVIDIA API key in nowa setup)
nowa --ai "Doctor appointment on Friday from 10am to 11:30am" --email "colleague@gmail.com"
```

### 4. Google Meet Auto-Creation
```bash
# Using --meet flag with recipient email
nowa --meet "jessicacharlet04@gmail.com"

# Dedicated meet command
nowa meet user@example.com "Quick Sync Call"
```

### 5. Interactive Terminal UI (TUI) Dashboard
```bash
# Launch interactive dashboard
nowa tui

# Or with --tui flag
nowa --tui
```

### 6. Today's & Upcoming Events
```bash
# Today's timeline
nowa today

# Upcoming events
nowa upcoming
nowa upcoming --days 14
```

### 7. Add Event with Flags
```bash
# Add event with Google Meet link & multiple recipient emails
nowa add "Team Sync" --at "tomorrow 3pm" --duration 1h --meet --email "user1@gmail.com user2@gmail.com"

# Bypass confirmation prompt (-y / --yes)
nowa add "Weekly Standup" --date tomorrow --time 09:00 -y
```

### 8. Edit & Delete Events
```bash
# Edit using flags
nowa edit <event-id> --title "Updated Standup" --time 09:30 --yes

# Delete event
nowa delete <event-id> --yes
```

### 9. Search & List Calendars
```bash
# Search events
nowa search "meeting"

# List calendars
nowa calendars
```

### 10. Display ASCII Banner Logo
```bash
nowa banner
```

## Architecture

```text
CLI commands (Commander) & TUI (Inquirer / oh-my-logo)
     ↓
Calendar Service (GoogleCalendarService)
     ↓
Google Client (GoogleCalendarClient & GoogleAuthManager)
     ↓
Google Calendar API v3
```

- `src/commands/`: CLI command definitions (`setup`, `status`, `reset`, `today`, `upcoming`, `add`, `meet`, `ai`, `tui`, `edit`, `delete`, `search`, `calendars`, `login`, `logout`).
- `src/google/`: Google OAuth 2.0 authorization manager and API v3 client wrapper.
- `src/services/`: Modular `CalendarService` interface and `GoogleCalendarService` implementation.
- `src/ui/`: Terminal formatters, `oh-my-logo` banner styling, error handlers, and interactive prompts.
- `src/utils/`: Natural date parsing, duration, and email validation utilities.

## Contributing

We welcome contributions of all kinds! Check out our beginner-friendly [Contributing Guide](CONTRIBUTING.md) to get started step-by-step.

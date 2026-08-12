# gcal

Manage Google Calendar directly from your terminal.

`gcal` is a fast, responsive command-line client built with Node.js, TypeScript, Commander, `oh-my-logo` TUI, and the official Google Calendar API.

## Features

- 📹 **Google Meet Auto-Creation & Multi-Recipient Invites**: Auto-generate Google Meet links and send simultaneous email invitations (`--meet`, `--email "user1@gmail.com user2@gmail.com"`).
- ⚡ **Direct Natural Language Scheduling**: Pass prompt strings directly like `gcal "make meeting at 9:00 today" --email "user@gmail.com"`.
- 💻 **Interactive TUI Dashboard**: Launch an interactive dashboard using `gcal tui` or `gcal --tui`.
- 🤖 **AI Natural Language Event Creation**: Use `--ai` powered by NVIDIA NIM API (`meta/llama-3.1-70b-instruct`) to parse prompts like `gcal --ai "team sync tomorrow 3pm"`.
- 🔐 **OAuth 2.0 Authentication**: Direct & secure authentication with Google.
- 📅 **List Today & Upcoming Events**: View `today` or `upcoming` events grouped by day.
- ➕ **Add & Meet Commands**: Flexible command flags (`--date`, `--time`, `--duration`, `--at`, `--email`, `--meet`) or interactive prompts.
- ✏️ **Edit & Delete Events**: Modify or remove events cleanly using event IDs.
- 🔍 **Search**: Search across events by keyword or title.
- 🗓️ **Calendars List**: View all available Google Calendars for your account.

## Installation

```bash
# Clone the repository
git clone https://github.com/jessicacharlet/gcal.git
cd gcal

# Install dependencies
npm install

# Build the project
npm run build

# Link binary globally
npm link
```

## OAuth 2.0 Configuration

`gcal` connects directly to your Google Calendar account using Google's official OAuth 2.0 API. 

### How to Get Your Free Google OAuth Credentials (5-Minute Setup)

To use `gcal`, you need a **Client ID** and **Client Secret** from Google Cloud Console. Here is how to get them step-by-step:

#### Step 1: Create a Google Cloud Project
1. Go to [console.cloud.google.com](https://console.cloud.google.com/) and sign in with your Google account.
2. Click the project selector dropdown at the top navigation bar → click **New Project**.
3. Name your project `gcal-cli` and click **Create**.

#### Step 2: Enable the Google Calendar API
1. In the top search bar, search for **Google Calendar API**.
2. Click on **Google Calendar API** from the results → click the blue **ENABLE** button.

#### Step 3: Configure the OAuth Consent Screen
1. On the left sidebar, go to **APIs & Services > OAuth consent screen**.
2. Select **External** and click **Create**.
3. Fill in **App name** (e.g., `gcal`) and your email for **User support email** and **Developer contact info**. Click **Save and Continue**.
4. Skip the **Scopes** page by clicking **Save and Continue**.
5. On the **Test users** page, click **+ ADD USERS**, type your personal `@gmail.com` email address, and click **Add**. *(This grants your account permission to log in).* Click **Save and Continue**.

#### Step 4: Create Desktop OAuth Credentials
1. On the left sidebar, go to **APIs & Services > Credentials**.
2. Click **+ CREATE CREDENTIALS** at the top → select **OAuth client ID**.
3. Set **Application type** to **Desktop app**.
4. Name it `gcal-desktop` and click **Create**.
5. Copy your **Client ID** and **Client Secret**.

#### Step 5: Save Credentials to `gcal`
Save your credentials in `~/.config/gcal/config.json` on your computer:

```json
{
  "clientId": "YOUR_CLIENT_ID.apps.googleusercontent.com",
  "clientSecret": "YOUR_CLIENT_SECRET"
}
```

Or set them as environment variables in your terminal:

```bash
export GCAL_CLIENT_ID="YOUR_CLIENT_ID.apps.googleusercontent.com"
export GCAL_CLIENT_SECRET="YOUR_CLIENT_SECRET"
```

## NVIDIA NIM API Key Configuration (`.env`)

`gcal` supports AI natural language event creation powered by NVIDIA NIM (`meta/llama-3.1-70b-instruct`).

### How to Get Your Free NVIDIA API Key (3-Minute Setup)

1. **Sign In / Register:** Go to [build.nvidia.com](https://build.nvidia.com) and sign in with your NVIDIA account.
2. **Generate Key:** Navigate to [build.nvidia.com/settings/api-keys](https://build.nvidia.com/settings/api-keys) (or view model `meta/llama-3.1-70b-instruct` in API catalog) and click **Get API Key** / **Generate API Key**.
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

You can also set `NVIDIA_API_KEY` as an environment variable or save `"nvidiaApiKey"` inside `~/.config/gcal/config.json`.

## Authentication

Connect your Google account via browser-based OAuth 2.0:

```bash
gcal login
```

Tokens are stored securely at `~/.config/gcal/tokens.json` (`0600` permissions).

To disconnect your session:

```bash
gcal logout
```

## Commands & Usage

### 1. Direct Natural Language Scheduling & Google Meet
```bash
# Direct natural language string with multiple email recipients
gcal "make a meet with ash at 9:00 today" --email "user1@gmail.com user2@gmail.com person3@gmail.com"

# Using --meet with recipient email
gcal --meet "jessicacharlet04@gmail.com"

# Dedicated meet command
gcal meet user@example.com "Quick Sync Call"
```

### 2. Interactive Terminal UI (TUI) Dashboard
```bash
# Launch interactive dashboard
gcal tui

# Or with --tui flag
gcal --tui
```

### 3. Today's & Upcoming Events
```bash
# Today's timeline
gcal today

# Upcoming events
gcal upcoming
gcal upcoming --days 14
```

### 4. Add Event with Google Meet & Attendees
```bash
# Add event with Google Meet link & multiple recipient emails
gcal add "Team Sync" --at "tomorrow 3pm" --duration 1h --meet --email "user1@gmail.com user2@gmail.com"

# Bypass confirmation prompt (-y / --yes)
gcal add "Weekly Standup" --date tomorrow --time 09:00 -y
```

### 5. AI Natural Language Event Creation (NVIDIA NIM)
```bash
# Top-level --ai option
gcal --ai "tomo 5:00pm to 10pm" --email "colleague@gmail.com"

# Sub-command ai
gcal ai "Team sync tomorrow 3pm to 4:30pm in Room 4B"
```

### 6. Edit & Delete Events
```bash
# Edit using flags
gcal edit <event-id> --title "Updated Standup" --time 09:30 --yes

# Delete event
gcal delete <event-id> --yes
```

### 7. Search & List Calendars
```bash
# Search events
gcal search "meeting"

# List calendars
gcal calendars
```

### 8. Display ASCII Banner Logo
```bash
gcal banner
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

- `src/commands/`: CLI command definitions (`today`, `upcoming`, `add`, `meet`, `ai`, `tui`, `edit`, `delete`, `search`, `calendars`, `login`, `logout`).
- `src/google/`: Google OAuth 2.0 authorization manager and API v3 client wrapper.
- `src/services/`: Modular `CalendarService` interface and `GoogleCalendarService` implementation.
- `src/ui/`: Terminal formatters, `oh-my-logo` banner styling, error handlers, and interactive prompts.
- `src/utils/`: Natural date parsing, duration, and email validation utilities.

## Contributing

We welcome contributions of all kinds! Check out our beginner-friendly [Contributing Guide](CONTRIBUTING.md) to get started step-by-step.



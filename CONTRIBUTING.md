# Contributing to `nowa` 🚀

Welcome! We are thrilled that you want to contribute to `nowa`. 

Whether you are fixing a typo, adding a feature, or writing your very first open-source pull request, this guide will walk you through every single step in plain, simple language. No prior experience with Google Cloud APIs required!

---

## 📋 Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Step 1: Setting Up Google Cloud Console (OAuth Credentials)](#step-1-setting-up-google-cloud-console)
3. [Step 2: Setting Up Your Local Codebase](#step-2-setting-up-your-local-codebase)
4. [Step 3: Configuring Local OAuth Credentials](#step-3-configuring-local-oauth-credentials)
5. [Step 4: Understanding the Codebase Architecture](#step-4-understanding-the-codebase-architecture)
6. [Step 5: How to Add a New Command (Step-by-Step Tutorial)](#step-5-how-to-add-a-new-command)
7. [Step 6: Testing & Building](#step-6-testing--building)
8. [Step 7: Submitting Your Pull Request (PR)](#step-7-submitting-your-pull-request)
9. [Troubleshooting Common Issues](#troubleshooting-common-issues)

---

## 1. Prerequisites

Before you start, make sure you have the following installed on your computer:

- **Node.js**: Version 18.0 or higher. Check by running `node -v` in your terminal. (Download from [nodejs.org](https://nodejs.org/)).
- **npm**: Comes bundled with Node.js. Check by running `npm -v`.
- **Git**: Check by running `git --version`.
- **A Google Account**: (e.g., your `@gmail.com` account).

---

## Step 1: Setting Up Google Cloud Console

Because `nowa` connects to real Google Calendar accounts, you need your own Google OAuth Client ID and Secret for testing. Follow these steps:

### 1.1 Create a Google Cloud Project
1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Sign in with your Google account.
3. Click on the project dropdown at the top navigation bar and click **"New Project"**.
4. Name your project (e.g., `nowa-dev`) and click **Create**.

### 1.2 Enable the Google Calendar API
1. In the search bar at the top, search for **"Google Calendar API"**.
2. Click on **Google Calendar API** under Marketplace results.
3. Click the blue **ENABLE** button.

### 1.3 Configure the OAuth Consent Screen
1. On the left sidebar, click **APIs & Services > OAuth consent screen** (or **Google Auth Platform**).
2. Select **External** and click **Create**.
3. Fill in basic information:
   - **App name**: `nowa-dev`
   - **User support email**: Choose your email address.
   - **Developer contact information**: Choose your email address.
4. Click **Save and Continue**.
5. On the **Scopes** tab, click **Save and Continue**.
6. On the **Test users** tab, click **+ ADD USERS**, type your personal Google email address, and click **Add**. *(This allows your email to log in during development).*
7. Click **Save and Continue**.

### 1.4 Create Desktop OAuth 2.0 Credentials
1. On the left sidebar, click **APIs & Services > Credentials**.
2. At the top, click **+ CREATE CREDENTIALS** > **OAuth client ID**.
3. Under **Application type**, choose **Desktop app**.
4. Name it `nowa-cli-dev` and click **Create**.
5. A popup will display your **Client ID** and **Client Secret**. Keep this window open or copy both strings!

---

## Step 2: Setting Up Your Local Codebase

### 2.1 Fork & Clone
1. Click the **Fork** button at the top-right of the `nowa` GitHub repository page.
2. Clone your fork to your computer:

```bash
git clone https://github.com/YOUR-USERNAME/nowa.git
cd nowa
```

### 2.2 Install Dependencies
Install all required Node.js libraries:

```bash
npm install
```

---

## Step 3: Configuring Local OAuth Credentials

Create a configuration file on your computer so `nowa` uses your new Google Client ID & Secret.

1. Create a directory named `.config/nowa` in your user home folder:

```bash
# macOS / Linux
mkdir -p ~/.config/nowa

# Windows (Command Prompt)
mkdir %USERPROFILE%\.config\nowa
```

2. Create a file named `config.json` inside `~/.config/nowa/` with your Client ID and Client Secret:

```json
{
  "clientId": "YOUR_CLIENT_ID_HERE.apps.googleusercontent.com",
  "clientSecret": "YOUR_CLIENT_SECRET_HERE"
}
```

3. Test authentication in your terminal:

```bash
npx tsx src/index.ts login
```

A browser window will pop up asking for permission to access your calendar. Click **Allow**.

---

## Step 4: Understanding the Codebase Architecture

`nowa` keeps code clean and modular. Here is where files live:

```text
nowa/
├── src/
│   ├── commands/             # Individual CLI command definitions
│   │   ├── today.ts          # Handles `nowa today`
│   │   ├── upcoming.ts       # Handles `nowa upcoming`
│   │   ├── add.ts            # Handles `nowa add`
│   │   ├── edit.ts           # Handles `nowa edit`
│   │   ├── delete.ts         # Handles `nowa delete`
│   │   ├── search.ts         # Handles `nowa search`
│   │   └── calendars.ts      # Handles `nowa calendars`
│   ├── google/               # Low-level Google API & OAuth handlers
│   │   ├── auth.ts           # Browser OAuth login server & token storage
│   │   └── calendar.ts       # Google Calendar API v3 API requests
│   ├── services/             # Core business logic layer
│   │   ├── calendar.service.ts         # Service interface definition
│   │   └── google-calendar.service.ts  # Converts Google API data to nowa models
│   ├── ui/                   # Terminal user interface
│   │   ├── formatters.ts     # Colors, date headers, tables, chalk styling
│   │   └── output.ts         # Success, error, warning log helpers
│   ├── utils/                # Date parsing & string helpers
│   ├── mac/helper.ts         # Runs the Mac Calendar helper app
│   ├── cli.ts                # Commander setup
│   └── index.ts              # CLI entry point
├── native/mac-helper/        # Source of the Swift app that uses the Mac's Calendar
├── mac/                      # The built app, shipped as is
```

---

## Step 5: How to Add a New Command

Let's walk through an example of adding a new CLI command `nowa ping`.

### 1. Create a new command file in `src/commands/ping.ts`:

```typescript
import { Command } from 'commander';
import { CalendarService } from '../services/calendar.service.js';
import { output } from '../ui/output.js';

export function registerPingCommand(program: Command, calendarService: CalendarService): void {
  program
    .command('ping')
    .description('Check connection to Google Calendar')
    .action(async () => {
      const isAuth = await calendarService.isAuthenticated();
      if (isAuth) {
        output.success('Connection active! Google Calendar is authenticated.');
      } else {
        output.warning('Not connected. Run `nowa login` to authenticate.');
      }
    });
}
```

### 2. Register your command in `src/index.ts`:

Import `registerPingCommand` and call it inside `createCLIProgram`:

```typescript
import { registerPingCommand } from './commands/ping.js';

// Inside createCLIProgram(calendarService):
registerPingCommand(program, service);
```

### 3. Test your new command:

```bash
npx tsx src/index.ts ping
```

---

## Step 6: Testing & Building

Before committing your code, make sure TypeScript compiles without any errors:

```bash
# Compile TypeScript to dist/
npm run build
```

**Mac Calendar helper:** `mac/NowaHelper.app` is prebuilt and kept in git, so every
release ships the same copy. Do not rebuild it unless you change
`native/mac-helper/`: it has no paid certificate, so macOS asks every user for
calendar access again after a rebuild. When you do change it, run
`npm run build:mac` (needs Swift: `xcode-select --install`) and commit `mac/`.

If there are any type errors, `tsc` will print the exact line number and file name to fix.

---

## Step 7: Submitting Your Pull Request

1. Create a new git branch for your feature:

```bash
git checkout -b feature/my-cool-feature
```

2. Add and commit your changes with a clear commit message:

```bash
git add .
git commit -m "feat: add ping command to check auth status"
```

3. Push your branch to GitHub:

```bash
git push origin feature/my-cool-feature
```

4. Go to `https://github.com/ashikpy/nowa` on GitHub and click **"Compare & pull request"**.
5. Write a short description of what your PR does and submit! 🎉

---

## ❓ Troubleshooting Common Issues

### Issue: `Error 401: invalid_client` when running `nowa login`
- **Cause 1**: The Client ID or Secret in `~/.config/nowa/config.json` doesn't match Google Cloud Console.
- **Cause 2**: Environment variables `NOWA_CLIENT_ID` or `NOWA_CLIENT_SECRET` were set with placeholder text in your terminal shell. Clear them by running `unset NOWA_CLIENT_ID NOWA_CLIENT_SECRET`.

### Issue: `Access blocked: nowa-dev has not completed the Google verification process`
- **Fix**: Make sure your Google email address is added under **Test Users** in the Google Cloud Console **OAuth consent screen** tab.

### Issue: `fish: Unknown command: unset`
- **Fix**: In Fish Shell, use `set -e NOWA_CLIENT_ID` and `set -e NOWA_CLIENT_SECRET` instead of `unset`.

---

## 💡 Need Help?

Don't hesitate to open an issue on GitHub if you get stuck or have questions. We are here to help you learn and succeed! Happy coding! 💻✨

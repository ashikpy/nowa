import { Command } from "commander";
import { createRequire } from "node:module";
import chalk from "chalk";
import { CalendarService } from "./services/calendar.service.js";
import { GoogleCalendarService } from "./services/google-calendar.service.js";
import { createCalendarService } from "./services/source.js";
import { registerLoginCommand } from "./commands/login.js";
import { registerLogoutCommand } from "./commands/logout.js";
import { registerTodayCommand } from "./commands/today.js";
import { registerUpcomingCommand } from "./commands/upcoming.js";
import { registerListCommand } from "./commands/list.js";
import { registerAddCommand } from "./commands/add.js";
import { registerEditCommand } from "./commands/edit.js";
import { registerDeleteCommand } from "./commands/delete.js";
import { registerSearchCommand } from "./commands/search.js";
import { registerCalendarsCommand } from "./commands/calendars.js";
import { registerNaturalCommand, handleNaturalLanguagePrompt } from "./commands/natural.js";
import { registerMeetCommand, createMeetEvent } from "./commands/meet.js";
import { registerTuiCommand, startTuiSession } from "./commands/tui.js";
import { registerSetupCommand } from "./commands/setup.js";
import { registerStatusCommand } from "./commands/status.js";
import { registerResetCommand } from "./commands/reset.js";
import { registerSourceCommand } from "./commands/source.js";
import { displayLogoBanner } from "./ui/banner.js";
import { handleError } from "./ui/errors.js";
import { output } from "./ui/output.js";
import { parseEmails } from "./utils/validation.js";

// Read the version from package.json so --version never goes stale
const { version } = createRequire(import.meta.url)("../package.json") as { version: string };

export function createCLIProgram(calendarService?: CalendarService): Command {
  const program = new Command();
  const service: CalendarService = calendarService || new GoogleCalendarService();
  // Setup and login are about the Google account, whatever source is active
  const googleService = service.source === "mac" ? new GoogleCalendarService() : service;

  program
    .name("nowa")
    .description("Nowa: Manage your Mac or Google Calendar from your terminal")
    .version(version)
    .argument("[prompt...]", "Plain-English request, e.g. \"lunch with Sam tomorrow 1pm\"")
    .option("--verbose", "Enable detailed error output and stack traces")
    .option("--tui", "Launch interactive oh-my-logo Terminal User Interface")
    .option(
      "--meet [email...]",
      "Auto-create a Google Meet event and optionally email recipient(s)",
    )
    .option("--email <emails...>", "Attendee email(s) to invite (supports multiple space or comma-separated emails)")
    .option("-y, --yes", "Skip confirmation prompts")
    .option("--no-logo", "Disable oh-my-logo ASCII banner display");

  program.hook("preAction", async (thisCommand, actionCommand) => {
    const opts = thisCommand.opts();

    // The root command also defines --yes, --meet and --email, so Commander hands
    // those flags to the root even when they come after a subcommand
    // ("nowa add x --yes"). Pass them down to the subcommand that runs.
    if (actionCommand !== thisCommand) {
      for (const key of ["yes", "meet", "email"]) {
        const ownsOption = actionCommand.options.some((o) => o.attributeName() === key);
        if (ownsOption && opts[key] !== undefined && actionCommand.getOptionValue(key) === undefined) {
          actionCommand.setOptionValue(key, opts[key]);
        }
      }
    }

    if (actionCommand.name() === "meet") {
      service.assertCanInvite?.();
    }

    // No banner when output is piped/redirected, or with --no-logo / NOWA_NO_LOGO=1
    if (opts.logo === false || !process.stdout.isTTY || process.env.NOWA_NO_LOGO) {
      return;
    }

    const cmdName = actionCommand.name();

    // Skip preAction banner display for commands/modes that handle their own logo
    if (cmdName === "tui" || cmdName === "banner") {
      return;
    }

    // For root program action (cmdName === "nowa" or "gcal"), check if it's launching interactive TUI
    if (cmdName === "nowa" || cmdName === "gcal") {
      const rootOpts = actionCommand.opts();
      const rawArgs = process.argv.slice(2);
      const isDefaultTui =
        rootOpts.tui ||
        (rootOpts.meet === undefined &&
          rootOpts.email === undefined &&
          rawArgs.length === 0);
      if (isDefaultTui) {
        return;
      }
    }

    // Map command names to banner text and subtitle
    const BANNER_MAP: Record<string, { text: string; subtitle: string }> = {
      today: { text: "TODAY", subtitle: "List events for today" },
      upcoming: { text: "UPCOMING", subtitle: "List upcoming events" },
      list: { text: "EVENTS", subtitle: "List calendar events" },
      add: { text: "ADD EVENT", subtitle: "Add new event to calendar" },
      edit: { text: "EDIT EVENT", subtitle: "Edit existing calendar event" },
      delete: { text: "DELETE", subtitle: "Delete event from calendar" },
      search: { text: "SEARCH", subtitle: "Search calendar events" },
      calendars: { text: "CALENDARS", subtitle: "List available calendars" },
      parse: { text: "QUICK ADD", subtitle: "Plain-English calendar requests" },
      meet: { text: "MEET", subtitle: "Auto-create Google Meet event" },
      setup: { text: "SETUP", subtitle: "Configure API credentials" },
      status: { text: "STATUS", subtitle: "Check connection & auth status" },
      source: { text: "SOURCE", subtitle: "Choose Mac or Google Calendar" },
      reset: { text: "RESET", subtitle: "Reset credentials and settings" },
      login: { text: "LOGIN", subtitle: "Authenticate with Google" },
      logout: { text: "LOGOUT", subtitle: "Disconnect Google account" },
      nowa: { text: "NOWA", subtitle: "Nowa · Terminal Calendar" },
      gcal: { text: "NOWA", subtitle: "Nowa · Terminal Calendar" },
    };

    const config = BANNER_MAP[cmdName] || {
      text: "NOWA",
      subtitle: "Nowa · Terminal Calendar",
    };
    await displayLogoBanner({
      text: config.text,
      subtitle: config.subtitle,
    });
  });

  program.action(async (promptParts, options) => {
      const positionalPrompt =
        Array.isArray(promptParts) && promptParts.length > 0
          ? promptParts.join(" ")
          : undefined;

      if (options.tui) {
        await startTuiSession(service);
      } else if (positionalPrompt) {
        await handleNaturalLanguagePrompt(positionalPrompt, service, {
          yes: options.yes,
          meet: options.meet,
          email: options.email,
        });
      } else if (options.meet !== undefined || options.email !== undefined) {
        const emailInputs: (string | string[])[] = [];
        if (options.meet) {
          if (typeof options.meet === "string") emailInputs.push(options.meet);
          else if (Array.isArray(options.meet)) emailInputs.push(...options.meet.filter((e: string | boolean): e is string => typeof e === "string"));
        }
        if (options.email) {
          if (Array.isArray(options.email)) emailInputs.push(...options.email);
          else emailInputs.push(options.email);
        }
        const attendees = parseEmails(emailInputs);
        await createMeetEvent(service, { attendees, yes: options.yes });
      } else {
        // Default action: launch interactive TUI if stdout is interactive TTY
        if (process.stdout.isTTY) {
          await startTuiSession(service);
        } else {
          program.outputHelp();
        }
      }
    });

  // Register CLI commands
  registerSetupCommand(program, googleService);
  registerStatusCommand(program, service);
  registerResetCommand(program, googleService);
  registerSourceCommand(program, service);
  registerLoginCommand(program, googleService);
  registerLogoutCommand(program, googleService);
  registerTodayCommand(program, service);
  registerUpcomingCommand(program, service);
  registerListCommand(program, service);
  registerAddCommand(program, service);
  registerMeetCommand(program, service);
  registerEditCommand(program, service);
  registerDeleteCommand(program, service);
  registerSearchCommand(program, service);
  registerCalendarsCommand(program, service);
  registerNaturalCommand(program, service);
  registerTuiCommand(program, service);

  // Standalone logo/banner command
  program
    .command("banner [text]")
    .alias("logo")
    .description("Display giant oh-my-logo ASCII banner")
    .option(
      "-p, --palette <name>",
      "Color palette (sunset, fire, nebula, ocean, matrix, gold, mint, etc.)",
      "sunset",
    )
    .option("--filled", "Use filled block logo font style", true)
    .option("--no-filled", "Disable filled block logo and use standard outline")
    .option(
      "--block-font <font>",
      "Block font style (block, chrome, shade, 3d, grid, etc.)",
      "block",
    )
    .action(async (text, options) => {
      await displayLogoBanner({
        text: text || "NOWA",
        palette: options.palette,
        filled: options.filled,
        blockFont: options.blockFont,
        subtitle: "Nowa · Terminal Calendar",
      });
    });

  return program;
}

export async function runCLI(
  calendarService?: CalendarService,
  argv = process.argv,
): Promise<void> {
  let program: Command | undefined;

  try {
    program = createCLIProgram(calendarService || (await createCalendarService()));
    await program.parseAsync(argv);
  } catch (error) {
    handleError(error, program?.opts().verbose);
  }
}

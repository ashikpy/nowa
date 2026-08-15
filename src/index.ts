#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import { CalendarService } from "./services/calendar.service.js";
import { GoogleCalendarService } from "./services/google-calendar.service.js";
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
import { registerAiCommand, handleNaturalLanguagePrompt } from "./commands/ai.js";
import { registerMeetCommand } from "./commands/meet.js";
import { registerTuiCommand, startTuiSession } from "./commands/tui.js";
import { registerSetupCommand } from "./commands/setup.js";
import { registerStatusCommand } from "./commands/status.js";
import { registerResetCommand } from "./commands/reset.js";
import { displayLogoBanner } from "./ui/banner.js";
import { handleError } from "./ui/errors.js";
import { output } from "./ui/output.js";
import { parseEmails } from "./utils/validation.js";

export function createCLIProgram(calendarService?: CalendarService): Command {
  const program = new Command();
  const service = calendarService || new GoogleCalendarService();

  program
    .name("gcal")
    .description("Manage Google Calendar from your terminal")
    .version("1.0.0")
    .argument("[prompt...]", "Natural language prompt to parse with AI")
    .option("--verbose", "Enable detailed error output and stack traces")
    .option("--tui", "Launch interactive oh-my-logo Terminal User Interface")
    .option(
      "--ai <prompt>",
      "Create calendar event using natural language AI (NVIDIA NIM Llama 3.1)",
    )
    .option(
      "--meet [email...]",
      "Auto-create a Google Meet event and optionally email recipient(s)",
    )
    .option("--email <emails...>", "Attendee email(s) to invite (supports multiple space or comma-separated emails)")
    .option("-y, --yes", "Bypass confirmation prompt")
    .option("--no-logo", "Disable oh-my-logo ASCII banner display");

  program.hook("preAction", async (thisCommand, actionCommand) => {
    const opts = thisCommand.opts();
    if (opts.logo === false) {
      return;
    }

    const cmdName = actionCommand.name();

    // Skip preAction banner display for commands/modes that handle their own logo
    if (cmdName === "tui" || cmdName === "banner") {
      return;
    }

    // For root program action (cmdName === "gcal"), check if it's launching interactive TUI
    if (cmdName === "gcal") {
      const rootOpts = actionCommand.opts();
      const rawArgs = process.argv.slice(2);
      const isDefaultTui =
        rootOpts.tui ||
        (!rootOpts.ai &&
          rootOpts.meet === undefined &&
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
      ai: { text: "AI CAL", subtitle: "Natural language AI calendar assistant" },
      meet: { text: "MEET", subtitle: "Auto-create Google Meet event" },
      setup: { text: "SETUP", subtitle: "Configure API credentials" },
      status: { text: "STATUS", subtitle: "Check connection & auth status" },
      reset: { text: "RESET", subtitle: "Reset credentials and settings" },
      login: { text: "LOGIN", subtitle: "Authenticate with Google" },
      logout: { text: "LOGOUT", subtitle: "Disconnect Google account" },
      gcal: { text: "GCAL", subtitle: "Google Calendar Terminal" },
    };

    const config = BANNER_MAP[cmdName] || {
      text: "GCAL",
      subtitle: "Google Calendar Terminal",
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
      } else if (options.ai) {
        await handleNaturalLanguagePrompt(options.ai, service, {
          yes: options.yes,
          meet: options.meet,
          email: options.email,
          ai: true,
        });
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
        const title =
          attendees.length > 0
            ? `Google Meet with ${attendees.join(", ")}`
            : "Google Meet";
        const now = new Date();
        const start = new Date(now.getTime() + 10 * 60 * 1000);
        const end = new Date(start.getTime() + 30 * 60 * 1000);

        const created = await service.createEvent({
          title,
          start,
          end,
          createMeetLink: true,
          attendees: attendees.length > 0 ? attendees : undefined,
        });

        output.success("Google Meet created & invite sent successfully!");
        output.plain("");
        output.plain(`${chalk.bold("Title:")} ${created.title}`);
        if (created.meetLink) {
          output.plain(
            `${chalk.bold("Meet Link:")} ${chalk.cyan(created.meetLink)}`,
          );
        }
        if (created.attendees && created.attendees.length > 0) {
          output.plain(
            `${chalk.bold("Sent To:")} ${created.attendees.join(", ")}`,
          );
        }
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
  registerSetupCommand(program, service);
  registerStatusCommand(program, service);
  registerResetCommand(program, service);
  registerLoginCommand(program, service);
  registerLogoutCommand(program, service);
  registerTodayCommand(program, service);
  registerUpcomingCommand(program, service);
  registerListCommand(program, service);
  registerAddCommand(program, service);
  registerMeetCommand(program, service);
  registerEditCommand(program, service);
  registerDeleteCommand(program, service);
  registerSearchCommand(program, service);
  registerCalendarsCommand(program, service);
  registerAiCommand(program, service);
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
        text: text || "GCAL",
        palette: options.palette,
        filled: options.filled,
        blockFont: options.blockFont,
        subtitle: "Google Calendar Terminal",
      });
    });

  return program;
}

export async function runCLI(
  calendarService?: CalendarService,
  argv = process.argv,
): Promise<void> {
  const service = calendarService || new GoogleCalendarService();
  const program = createCLIProgram(service);

  try {
    await program.parseAsync(argv);
  } catch (error) {
    const opts = program.opts();
    handleError(error, opts.verbose);
  }
}

async function main() {
  await runCLI();
}

if (
  process.argv[1] &&
  (process.argv[1].endsWith("index.ts") ||
    process.argv[1].endsWith("index.js") ||
    process.argv[1].includes("gcal"))
) {
  main().catch((err) => handleError(err));
}

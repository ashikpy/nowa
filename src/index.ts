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
import { registerAiCommand, handleAiEventCreation, handleLocalEventCreation } from "./commands/ai.js";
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
      "--meet [email]",
      "Auto-create a Google Meet event and optionally email recipient",
    )
    .option("--email <email>", "Attendee email(s) to invite")
    .option("-y, --yes", "Bypass confirmation prompt")
    .action(async (promptParts, options) => {
      const positionalPrompt =
        Array.isArray(promptParts) && promptParts.length > 0
          ? promptParts.join(" ")
          : undefined;

      if (options.tui) {
        await startTuiSession(service);
      } else if (options.ai) {
        await handleAiEventCreation(options.ai, service, {
          yes: options.yes,
          meet: options.meet,
          email: options.email,
        });
      } else if (positionalPrompt) {
        await handleLocalEventCreation(positionalPrompt, service, {
          yes: options.yes,
          meet: options.meet,
          email: options.email,
        });
      } else if (options.meet !== undefined) {
        const emailInputs = [
          typeof options.meet === "string" ? options.meet : undefined,
          options.email,
        ].filter((e): e is string => !!e && !!e.trim());
        const attendees = parseEmails(emailInputs.join(","));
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

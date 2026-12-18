import chalk from 'chalk';
import { symbols } from './output.js';
import { CLIError } from '../utils/errors.js';

export function handleError(error: unknown, verbose = false): void {
  const isDebug = verbose || process.env.DEBUG === 'nowa' || process.env.DEBUG === 'gcal' || process.env.DEBUG === '*';

  if (error instanceof CLIError) {
    console.error(`\n${symbols.error} ${chalk.red(error.message)}`);
    if (error.suggestion) {
      console.error(`\n${chalk.dim(error.suggestion)}`);
    }
    if (isDebug && error.stack) {
      console.error(`\n${chalk.dim('Stack Trace:')}\n${chalk.dim(error.stack)}`);
    }
    process.exitCode = 1;
    return;
  }

  // Generic/Unknown technical error translation
  const err = error as Error;
  const msg = err?.message || String(error);

  if (
    (error as any)?.name === 'ExitPromptError' ||
    msg.includes('SIGINT') ||
    msg.includes('User force closed the prompt')
  ) {
    console.log(chalk.dim('\nCancelled.\n'));
    process.exit(130);
  }

  if (
    msg.includes('401') ||
    msg.toLowerCase().includes('unauthorized') ||
    msg.toLowerCase().includes('invalid credentials') ||
    msg.toLowerCase().includes('invalid_client') ||
    msg.toLowerCase().includes('invalid_grant')
  ) {
    console.error(`\n${symbols.error} ${chalk.red('Your Google Calendar authentication session is invalid or expired.')}`);
    console.error(`\n${chalk.dim('Please re-authenticate by running:\n\n  nowa login --force')}`);
  } else if (msg.includes('404') || msg.toLowerCase().includes('not found')) {
    console.error(`\n${symbols.error} ${chalk.red('The requested event or calendar was not found.')}`);
    console.error(`\n${chalk.dim('Run:\n\n  nowa list')}`);
  } else if (msg.includes('ENOTFOUND') || msg.includes('ECONNREFUSED') || msg.toLowerCase().includes('fetch failed')) {
    console.error(`\n${symbols.error} ${chalk.red('Unable to connect to Google Calendar servers.')}`);
    console.error(`\n${chalk.dim('Please check your internet connection and try again.')}`);
  } else {
    console.error(`\n${symbols.error} ${chalk.red('An unexpected error occurred.')}`);
    if (err?.message) {
      console.error(`${chalk.dim(err.message)}`);
    }
    console.error(`\n${chalk.dim('If the issue persists, run with --verbose for detailed log output.')}`);
  }

  if (isDebug && err?.stack) {
    console.error(`\n${chalk.dim('Stack Trace:')}\n${chalk.dim(err.stack)}`);
  }

  process.exitCode = 1;
}

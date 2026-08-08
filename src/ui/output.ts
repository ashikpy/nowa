import chalk from 'chalk';

export const symbols = {
  success: chalk.green('✓'),
  error: chalk.red('✗'),
  warning: chalk.yellow('⚠'),
  info: chalk.blue('ℹ')
};

export const output = {
  success(message: string): void {
    console.log(`${symbols.success} ${chalk.bold(message)}`);
  },

  error(message: string): void {
    console.error(`${symbols.error} ${chalk.red(message)}`);
  },

  warning(message: string): void {
    console.warn(`${symbols.warning} ${chalk.yellow(message)}`);
  },

  info(message: string): void {
    console.log(`${symbols.info} ${chalk.cyan(message)}`);
  },

  plain(message: string): void {
    console.log(message);
  },

  heading(title: string): void {
    console.log(chalk.bold.underline(title));
  },

  divider(length = 40): void {
    console.log(chalk.dim('─'.repeat(length)));
  }
};

import type { BlockFont } from 'oh-my-logo';
import chalk from 'chalk';
import { formatHeaderDate } from '../utils/dates.js';

export const SUPPORTED_PALETTES = [
  { name: 'sunset', label: '🌅 Sunset (Orange/Red)' },
  { name: 'fire', label: '🔥 Fire (Red/Orange/Pink)' },
  { name: 'nebula', label: '🌌 Nebula (Purple/Pink)' },
  { name: 'ocean', label: '🌊 Ocean (Blue/Violet)' },
  { name: 'matrix', label: '💻 Matrix (Green)' },
  { name: 'gold', label: '✨ Gold (Orange/Yellow)' },
  { name: 'mint', label: '🍃 Mint (Cyan/Blue)' },
  { name: 'coral', label: '🪸 Coral (Pink/Peach)' },
  { name: 'purple', label: '🔮 Purple (Blue/Purple)' },
  { name: 'dawn', label: '🌅 Dawn (Cyan/Blue)' },
  { name: 'grad-blue', label: '💎 Grad Blue (Blue/Indigo)' }
];

export async function renderLogoBanner(options: {
  text?: string;
  palette?: string;
  filled?: boolean;
  blockFont?: BlockFont;
} = {}): Promise<void> {
  const text = options.text || 'NOWA';
  const palette = options.palette || 'sunset';
  const filled = options.filled !== false;

  try {
    // Loaded on demand: oh-my-logo is slow to import and most commands never draw the banner
    const { render, renderFilled } = await import('oh-my-logo');
    if (filled) {
      await renderFilled(text, { palette, font: options.blockFont || 'block' });
    } else {
      const ascii = await render(text, { palette, direction: 'vertical' });
      console.log(ascii);
    }
  } catch (error) {
    console.log(chalk.bold.cyan(`=== ${text} ===`));
  }
}

export async function displayLogoBanner(options: {
  text?: string;
  palette?: string;
  filled?: boolean;
  blockFont?: BlockFont;
  subtitle?: string;
  calendarId?: string;
  todayCount?: number;
} = {}): Promise<void> {
  const text = options.text || 'NOWA';
  const palette = options.palette || 'sunset';

  await renderLogoBanner({
    text,
    palette,
    filled: options.filled !== false,
    blockFont: options.blockFont
  });

  const todayStr = formatHeaderDate(new Date());
  const calStr = options.calendarId ? `Calendar: ${chalk.bold.yellow(options.calendarId)}` : '';
  const countStr = options.todayCount !== undefined ? `Today: ${chalk.bold.green(`${options.todayCount} event(s)`)}` : '';

  const metaParts = [chalk.dim(todayStr), calStr, countStr].filter(Boolean);
  
  if (options.subtitle) {
    console.log(chalk.bold.cyan(`  ${options.subtitle}`));
  }
  console.log(`  ${metaParts.join(chalk.dim('  •  '))}`);
  console.log(chalk.dim('─'.repeat(55)));
  console.log('');
}

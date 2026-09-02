import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { format, isValid } from 'date-fns';
import * as chrono from 'chrono-node';
import { CLIError } from '../utils/errors.js';
import { output } from '../ui/output.js';

export interface ParsedAIEvent {
  title: string;
  start: Date;
  end: Date;
  location?: string;
  description?: string;
}

export class NvidiaNimService {
  private baseUrl = 'https://integrate.api.nvidia.com/v1';
  private model = 'meta/llama-3.1-70b-instruct';
  private defaultApiKey = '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';

  public parseLocalEventInput(prompt: string, referenceDate: Date = new Date()): ParsedAIEvent {
    let normalizedPrompt = prompt
      .replace(/\bat\s+starting\s+from\b/gi, 'from')
      .replace(/\bstarting\s+from\b/gi, 'from')
      .replace(/\bstarting\s+at\b/gi, 'at')
      .replace(/\b(\d{1,2})\s*to\s*(\d{1,2})\s*(am|pm)\b/gi, '$1$3 to $2$3');

    // 1. Convert o'clock + night/evening/afternoon/morning/pm/am directly
    normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*['"\u2018\u2019]?\s*o\s*['"\u2018\u2019]?\s*clock\s*(?:at\s+|in\s+the\s+)?(?:night|tonight|evening|pm)/gi, '$1 PM');
    normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*['"\u2018\u2019]?\s*o\s*['"\u2018\u2019]?\s*clock\s*(?:at\s+|in\s+the\s+)?afternoon/gi, '$1 PM');
    normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*['"\u2018\u2019]?\s*o\s*['"\u2018\u2019]?\s*clock\s*(?:at\s+|in\s+the\s+)?morning/gi, '$1 AM');
    normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*['"\u2018\u2019]?\s*o\s*['"\u2018\u2019]?\s*clock/gi, '$1:00');

    // 2. Convert raw hour + time of day
    normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*(?:at\s+|in\s+the\s+)?(?:night|tonight|evening)/gi, '$1 PM');
    normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*(?:at\s+|in\s+the\s+)?afternoon/gi, '$1 PM');
    normalizedPrompt = normalizedPrompt.replace(/(\d{1,2})\s*(?:at\s+|in\s+the\s+)?morning/gi, '$1 AM');

    const parsedResults = chrono.parse(normalizedPrompt, referenceDate);

    let start: Date;
    let end: Date;
    let remainingText = normalizedPrompt;

    if (parsedResults && parsedResults.length > 0) {
      const result = parsedResults[0];
      start = result.start.date();
      end = result.end ? result.end.date() : new Date(start.getTime() + 60 * 60 * 1000);

      // Clean date/time parts from normalized prompt to get title
      remainingText = normalizedPrompt
        .replace(result.text, ' ')
        .replace(/\b(?:today|tomorrow|tonight|night|evening|afternoon|morning|pm|am)\b/gi, ' ')
        .replace(/\b(?:at\s+starting\s+from|starting\s+from|starting\s+at|at|on|in|by|for|the|this|next|from|to)\b/gi, ' ')
        .replace(/(\d{1,2})\s*['"\u2018\u2019]?\s*o\s*['"\u2018\u2019]?\s*clock/gi, ' ')
        .replace(/['"\u2018\u2019]o\s*clock/gi, ' ')
        .replace(/\d{1,2}(?::\d{2})?/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    } else {
      // Default to next upcoming hour if prompt doesn't specify a date
      const now = new Date(referenceDate);
      start = new Date(now.getTime() + 30 * 60 * 1000);
      end = new Date(start.getTime() + 60 * 60 * 1000);
    }

    if (end.getTime() <= start.getTime()) {
      end = new Date(start.getTime() + 60 * 60 * 1000);
    }

    let location: string | undefined = undefined;

    const locMatch = remainingText.match(/(?:in|at)\s+([^,]+)$/i);
    if (locMatch) {
      location = locMatch[1].trim();
      remainingText = remainingText.replace(locMatch[0], '').trim();
    }

    let title = remainingText
      .replace(/^(?:make\s+a\s+meet|schedule\s+a\s+meet|create\s+an?\s+event|add\s+an?\s+event|make\s+event|schedule\s+event)\s+/i, '')
      .trim();

    if (!title) {
      title = 'Event';
    } else if (title.toLowerCase().startsWith('with ')) {
      const personName = title.slice(5).trim();
      title = personName ? `Meeting with ${personName.charAt(0).toUpperCase() + personName.slice(1)}` : 'Meeting';
    } else {
      title = title.charAt(0).toUpperCase() + title.slice(1);
    }

    return {
      title,
      start,
      end,
      location
    };
  }

  private async loadEnv(): Promise<void> {
    if (typeof (process as any).loadEnvFile === 'function') {
      try {
        (process as any).loadEnvFile(path.join(process.cwd(), '.env'));
      } catch {
        // Ignore
      }
    }

    const envPaths = [
      path.join(process.cwd(), '.env'),
      path.join(os.homedir(), '.config', 'gcal', '.env')
    ];

    for (const envPath of envPaths) {
      try {
        const content = await fs.readFile(envPath, 'utf-8');
        for (const line of content.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const eqIdx = trimmed.indexOf('=');
          if (eqIdx > 0) {
            const key = trimmed.substring(0, eqIdx).trim();
            let val = trimmed.substring(eqIdx + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
              val = val.slice(1, -1);
            }
            if (!process.env[key]) {
              process.env[key] = val;
            }
          }
        }
      } catch {
        // Ignore
      }
    }
  }

  public async resolveApiKey(): Promise<string | null> {
    await this.loadEnv();

    const envKey =
      process.env.NOWA_NVIDIA_API_KEY ||
      process.env.NVIDIA_API_KEY ||
      process.env.NIM_API_KEY ||
      process.env.GCAL_NVIDIA_API_KEY;

    if (envKey && envKey.trim().length > 0) {
      return envKey.trim();
    }

    for (const confDir of ['nowa', 'gcal']) {
      try {
        const configPath = path.join(os.homedir(), '.config', confDir, 'config.json');
        const data = await fs.readFile(configPath, 'utf-8');
        const parsed = JSON.parse(data);
        if (parsed.nvidiaApiKey && typeof parsed.nvidiaApiKey === 'string' && parsed.nvidiaApiKey.trim().length > 0) {
          return parsed.nvidiaApiKey.trim();
        }
      } catch {
        // Config error ignored
      }
    }

    return null;
  }

  public async parseEventInput(prompt: string, referenceDate: Date = new Date()): Promise<ParsedAIEvent> {
    if (!prompt || !prompt.trim()) {
      throw new CLIError('Prompt cannot be empty. Example: nowa --ai "tomorrow 5:00pm to 10pm"');
    }

    const apiKey = await this.resolveApiKey();
    if (!apiKey) {
      throw new CLIError(
        'NVIDIA API key is not configured for AI mode.',
        'Run `nowa setup` to add your NVIDIA API key, or use direct local parsing:\n  nowa "read book tomorrow 8pm"'
      );
    }

    try {
      const formattedNow = referenceDate.toISOString();
      const dayOfWeek = format(referenceDate, 'EEEE');
      const localDateStr = format(referenceDate, 'yyyy-MM-dd HH:mm:ss (EEEE)');

      const systemPrompt = `You are a calendar assistant. Parse the user's natural language input into a calendar event.
Current Date and Time Context:
- ISO timestamp: ${formattedNow}
- Local formatted: ${localDateStr}
- Day of week: ${dayOfWeek}

Instructions:
1. Return ONLY a single raw valid JSON object with no markdown block formatting, extra text, or preamble.
2. JSON structure MUST be:
{
  "title": string,
  "start": string,
  "end": string,
  "location": string or null,
  "description": string or null
}
3. Interpret relative terms like "today", "tomorrow", "tomo", "next Monday", "this Friday" relative to Current Date.
4. If end time is not provided, set end time to 1 hour after start time.
5. Ensure start and end include exact date and time. Do NOT return placeholders or code.`;

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          model: this.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt.trim() }
          ],
          temperature: 0.2,
          top_p: 0.7,
          max_tokens: 1024,
          stream: false
        })
      });

      if (!response.ok) {
        throw new CLIError(`NVIDIA NIM API HTTP ${response.status}`);
      }

      const data: any = await response.json();
      const content: string = data.choices?.[0]?.message?.content || '';

      if (!content.trim()) {
        throw new CLIError('Empty AI response');
      }

      let cleanedJson = content.trim();
      if (cleanedJson.startsWith('```')) {
        cleanedJson = cleanedJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      }

      const parsed = JSON.parse(cleanedJson);
      const startDate = new Date(parsed.start);
      const endDate = new Date(parsed.end);

      if (!isValid(startDate) || !isValid(endDate)) {
        throw new CLIError('Invalid dates in AI response');
      }

      if (endDate.getTime() <= startDate.getTime()) {
        endDate.setTime(startDate.getTime() + 60 * 60 * 1000);
      }

      return {
        title: parsed.title && parsed.title.trim() ? parsed.title.trim() : 'Event',
        start: startDate,
        end: endDate,
        location: parsed.location || undefined,
        description: parsed.description || undefined
      };
    } catch {
      // Fall back smoothly to smart local chrono parser
      return this.parseLocalEventInput(prompt, referenceDate);
    }
  }
}

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { format, isValid } from 'date-fns';
import { CLIError } from '../utils/errors.js';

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

  private async loadEnv(): Promise<void> {
    // 1. Try built-in Node loadEnvFile
    if (typeof (process as any).loadEnvFile === 'function') {
      try {
        (process as any).loadEnvFile(path.join(process.cwd(), '.env'));
      } catch {
        // Ignore if file doesn't exist
      }
    }

    // 2. Manual fallback parser for .env in process.cwd() or ~/.config/gcal/.env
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
        // Ignore if file doesn't exist
      }
    }
  }

  private async resolveApiKey(): Promise<string> {
    await this.loadEnv();

    // 1. Check environment variables
    const envKey =
      process.env.NVIDIA_API_KEY ||
      process.env.NIM_API_KEY ||
      process.env.GCAL_NVIDIA_API_KEY;

    if (envKey && envKey.trim().length > 0) {
      return envKey.trim();
    }

    // 2. Check config file (~/.config/gcal/config.json)
    try {
      const configPath = path.join(os.homedir(), '.config', 'gcal', 'config.json');
      const data = await fs.readFile(configPath, 'utf-8');
      const parsed = JSON.parse(data);
      if (parsed.nvidiaApiKey && typeof parsed.nvidiaApiKey === 'string') {
        return parsed.nvidiaApiKey.trim();
      }
    } catch {
      // Config file read error ignored
    }

    // 3. Fallback to embedded default key
    return this.defaultApiKey;
  }

  public async parseEventInput(prompt: string, referenceDate: Date = new Date()): Promise<ParsedAIEvent> {
    if (!prompt || !prompt.trim()) {
      throw new CLIError('AI prompt cannot be empty. Example: gcal --ai "tomo 5:00pm to 10pm"');
    }

    const apiKey = await this.resolveApiKey();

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
  "title": string, // Title of event. Default to "Event" if not explicitly specified.
  "start": string, // ISO 8601 string format (e.g., "2026-08-12T17:00:00")
  "end": string,   // ISO 8601 string format (e.g., "2026-08-12T22:00:00")
  "location": string or null, // Optional location
  "description": string or null // Optional description
}
3. Interpret relative terms like "today", "tomorrow", "tomo", "next Monday", "this Friday" relative to Current Date.
4. If end time is not provided, set end time to 1 hour after start time.
5. Ensure start and end include exact date and time. Do NOT return placeholders or code.`;

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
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
        const errText = await response.text();
        throw new CLIError(`NVIDIA NIM API request failed [Status ${response.status}]: ${errText}`);
      }

      const data: any = await response.json();
      const content: string = data.choices?.[0]?.message?.content || '';

      if (!content.trim()) {
        throw new CLIError('NVIDIA NIM API returned an empty response.');
      }

      // Clean response (strip markdown code blocks if model wrapped it in ```json)
      let cleanedJson = content.trim();
      if (cleanedJson.startsWith('```')) {
        cleanedJson = cleanedJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      }

      const parsed = JSON.parse(cleanedJson);

      const startDate = new Date(parsed.start);
      const endDate = new Date(parsed.end);

      if (!isValid(startDate) || !isValid(endDate)) {
        throw new CLIError(`AI generated invalid date values: start="${parsed.start}", end="${parsed.end}"`);
      }

      if (endDate.getTime() <= startDate.getTime()) {
        // Fallback: if end is before/equal to start, add 1 hour
        endDate.setTime(startDate.getTime() + 60 * 60 * 1000);
      }

      return {
        title: parsed.title && parsed.title.trim() ? parsed.title.trim() : 'Event',
        start: startDate,
        end: endDate,
        location: parsed.location || undefined,
        description: parsed.description || undefined
      };
    } catch (err: any) {
      if (err instanceof CLIError) {
        throw err;
      }
      if (err instanceof SyntaxError) {
        throw new CLIError(`Failed to parse AI response JSON: ${err.message}`);
      }
      throw new CLIError(`Error calling NVIDIA NIM API: ${err?.message || err}`);
    }
  }
}

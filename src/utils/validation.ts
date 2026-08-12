import { ValidationError } from './errors.js';

export function validateTitle(title: string): string {
  if (!title || !title.trim()) {
    throw new ValidationError('Event title cannot be empty.');
  }
  return title.trim();
}

export function validateEventId(id: string): string {
  if (!id || !id.trim()) {
    throw new ValidationError('Please provide a valid event ID.');
  }
  return id.trim();
}

export function validateDuration(minutes: number): number {
  if (isNaN(minutes) || minutes <= 0) {
    throw new ValidationError('Duration must be greater than zero.');
  }
  return minutes;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function parseEmails(input?: string | string[]): string[] {
  if (!input) return [];

  const rawList = Array.isArray(input) ? input : input.split(/[,;\s]+/);
  const emails: string[] = [];

  for (const item of rawList) {
    const trimmed = item.trim();
    if (trimmed) {
      if (!isValidEmail(trimmed)) {
        throw new ValidationError(`Invalid email address: "${trimmed}"`);
      }
      emails.push(trimmed);
    }
  }

  return emails;
}

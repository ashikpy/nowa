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

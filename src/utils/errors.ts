export class CLIError extends Error {
  public readonly userMessage?: string;
  public readonly suggestion?: string;

  constructor(message: string, suggestion?: string) {
    super(message);
    this.name = 'CLIError';
    this.userMessage = message;
    this.suggestion = suggestion;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class AuthenticationError extends CLIError {
  constructor(message = 'Your Google Calendar session has expired.', suggestion = 'Run: nowa login --force') {
    super(message, suggestion);
    this.name = 'AuthenticationError';
  }
}

export class EventNotFoundError extends CLIError {
  constructor(eventId: string, suggestion = 'Run `nowa list --week` to see events and their IDs.') {
    super(`Event with ID "${eventId}" was not found.`, suggestion);
    this.name = 'EventNotFoundError';
  }
}

export class ValidationError extends CLIError {
  constructor(message: string, suggestion?: string) {
    super(message, suggestion);
    this.name = 'ValidationError';
  }
}

export class NetworkError extends CLIError {
  constructor(message = 'Unable to reach Google Calendar servers.', suggestion = 'Please check your internet connection and try again.') {
    super(message, suggestion);
    this.name = 'NetworkError';
  }
}

export class CalendarApiError extends CLIError {
  constructor(message: string, suggestion?: string) {
    super(message, suggestion);
    this.name = 'CalendarApiError';
  }
}

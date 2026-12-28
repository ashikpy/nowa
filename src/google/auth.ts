import type { OAuth2Client, Credentials } from 'google-auth-library';
import * as http from 'node:http';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import open from 'open';
import { output } from '../ui/output.js';
import { AuthenticationError, CLIError } from '../utils/errors.js';
import { escapeHtml } from '../ui/text.js';

const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;

/** Loads googleapis only when Google is actually called: it adds about a second to start-up. */
async function newOAuth2Client(clientId: string, clientSecret: string, redirectUri: string): Promise<OAuth2Client> {
  const { google } = await import('googleapis');
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

const SCOPES = ['https://www.googleapis.com/auth/calendar'];

// Google shows "Access blocked" on its own page and does not redirect back,
// so nowa cannot detect it and has to print the fix up front.
const ACCESS_BLOCKED_HINT =
  'If Google says "Access blocked", your Google Cloud app is still in Testing mode.\n' +
  'Open https://console.cloud.google.com/auth/audience, select your project and click "Publish app".';

export interface AuthConfig {
  clientId?: string;
  clientSecret?: string;
  configDir?: string;
}

export class GoogleAuthManager {
  private configDir: string;
  private tokenPath: string;
  private configPath: string;
  private legacyConfigDir: string;
  private oauth2Client: OAuth2Client | null = null;

  constructor(config?: AuthConfig) {
    this.configDir = config?.configDir || path.join(os.homedir(), '.config', 'nowa');
    this.legacyConfigDir = path.join(os.homedir(), '.config', 'gcal');
    this.tokenPath = path.join(this.configDir, 'tokens.json');
    this.configPath = path.join(this.configDir, 'config.json');
  }

  public async getCredentialsConfig(): Promise<{ clientId: string; clientSecret: string }> {
    // 1. Config file ~/.config/nowa/config.json or fallback ~/.config/gcal/config.json
    for (const confPath of [this.configPath, path.join(this.legacyConfigDir, 'config.json')]) {
      try {
        const data = await fs.readFile(confPath, 'utf-8');
        const parsed = JSON.parse(data);
        if (
          parsed.clientId &&
          parsed.clientSecret &&
          !parsed.clientId.includes('your-client-id')
        ) {
          return { clientId: parsed.clientId, clientSecret: parsed.clientSecret };
        }
      } catch {
        // Ignore if file doesn't exist
      }
    }

    // 2. Environment variables (ignoring template/placeholder strings)
    const envClientId = process.env.NOWA_CLIENT_ID || process.env.GCAL_CLIENT_ID;
    const envClientSecret = process.env.NOWA_CLIENT_SECRET || process.env.GCAL_CLIENT_SECRET;

    if (
      envClientId &&
      envClientSecret &&
      !envClientId.includes('your-client-id') &&
      !envClientSecret.includes('your-client-secret')
    ) {
      return {
        clientId: envClientId,
        clientSecret: envClientSecret
      };
    }

    // 3. If credentials are missing, raise helpful configuration error
    throw new CLIError(
      'Google OAuth credentials are not configured.',
      'Run `nowa setup` to set up your Google Client ID & Secret interactively,\nor save them to ~/.config/nowa/config.json.'
    );
  }

  public async getOAuth2Client(): Promise<OAuth2Client> {
    if (this.oauth2Client) {
      return this.oauth2Client;
    }

    const { clientId, clientSecret } = await this.getCredentialsConfig();
    const client = await newOAuth2Client(clientId, clientSecret, 'http://localhost:3000/oauth2callback');

    const tokens = await this.loadTokens();
    if (!tokens || (!tokens.access_token && !tokens.refresh_token)) {
      throw new AuthenticationError(
        'You are not logged in to Google Calendar. Please run `nowa login` to connect your account.'
      );
    }

    client.setCredentials(tokens);
    client.on('tokens', (newTokens) => {
      const merged = { ...tokens, ...newTokens };
      this.saveTokens(merged).catch((err) => {
        output.warning(`Failed to save refreshed tokens: ${err.message}`);
      });
    });

    this.oauth2Client = client;
    return client;
  }

  public async hasCredentialsConfig(): Promise<boolean> {
    try {
      const { clientId, clientSecret } = await this.getCredentialsConfig();
      return !!(clientId && clientSecret);
    } catch {
      return false;
    }
  }

  public async isAuthenticated(): Promise<boolean> {
    const tokens = await this.loadTokens();
    return !!(tokens && (tokens.access_token || tokens.refresh_token));
  }

  public async login(): Promise<Credentials> {
    const { clientId, clientSecret } = await this.getCredentialsConfig();

    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (err: Error | null, tokens?: Credentials) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        server.close();
        if (err) reject(err);
        else resolve(tokens as Credentials);
      };

      const timer = setTimeout(() => {
        finish(
          new AuthenticationError(
            'Login timed out: Google sign-in was not completed within 5 minutes.',
            `${ACCESS_BLOCKED_HINT}\nThen run \`nowa login\` again and finish signing in within 5 minutes.`
          )
        );
      }, LOGIN_TIMEOUT_MS);

      const server = http.createServer(async (req, res) => {
        try {
          if (!req.url?.startsWith('/oauth2callback')) {
            res.writeHead(404);
            res.end('Not Found');
            return;
          }

          const urlObj = new URL(req.url, 'http://localhost:3000');
          const code = urlObj.searchParams.get('code');
          const error = urlObj.searchParams.get('error');

          if (error) {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end(`<h1>Authentication Failed</h1><p>Error: ${escapeHtml(error)}</p><p>Return to your terminal.</p>`);
            const hint =
              error === 'access_denied'
                ? `Sign-in was cancelled or blocked.\n${ACCESS_BLOCKED_HINT}\nThen run \`nowa login\` again.`
                : 'Run `nowa login` to try again.';
            finish(new AuthenticationError(`Google sign-in failed: ${error}`, hint));
            return;
          }

          if (!code) {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end('<h1>Authentication Failed</h1><p>Missing authorization code.</p>');
            finish(new AuthenticationError('Google did not return an authorization code.', 'Run `nowa login` to try again.'));
            return;
          }

          const port = (server.address() as any)?.port || 3000;
          const redirectUri = `http://localhost:${port}/oauth2callback`;
          const client = await newOAuth2Client(clientId, clientSecret, redirectUri);

          const { tokens } = await client.getToken(code);
          await this.saveTokens(tokens);
          client.setCredentials(tokens);
          this.oauth2Client = client;

          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(`
            <!DOCTYPE html>
            <html>
              <head><title>nowa Authentication</title></head>
              <body style="font-family: system-ui, -apple-system, sans-serif; text-align: center; padding-top: 60px; background: #0f172a; color: #f8fafc;">
                <h1 style="color: #38bdf8; font-size: 2rem;">Authentication Successful!</h1>
                <p style="font-size: 1.1rem; color: #cbd5e1;">Google Calendar is now connected to <code>nowa</code>.</p>
                <p style="color: #94a3b8;">You can close this tab and return to your terminal.</p>
              </body>
            </html>
          `);

          finish(null, tokens);
        } catch (err: any) {
          res.writeHead(500, { 'Content-Type': 'text/html' });
          res.end(`<h1>Authentication Error</h1><p>${escapeHtml(String(err?.message || err))}</p>`);
          finish(err);
        }
      });

      server.listen(0, async () => {
        const address = server.address();
        const port = typeof address === 'object' && address ? address.port : 3000;
        const redirectUri = `http://localhost:${port}/oauth2callback`;

        const client = await newOAuth2Client(clientId, clientSecret, redirectUri);
        const authUrl = client.generateAuthUrl({
          access_type: 'offline',
          scope: SCOPES,
          prompt: 'consent'
        });

        output.info('Opening browser for Google Authentication...');
        output.plain(`If your browser does not open automatically, visit this URL:\n${authUrl}\n`);
        output.plain(`${ACCESS_BLOCKED_HINT}\n`);
        output.plain('Waiting for you to finish signing in (times out after 5 minutes, Ctrl+C to cancel)...');

        try {
          await open(authUrl);
        } catch {
          // If open fails, user can follow terminal link
        }
      });

      server.on('error', (err) => {
        finish(err);
      });
    });
  }

  public async logout(): Promise<void> {
    try {
      await fs.unlink(this.tokenPath);
    } catch {
      // Ignore if file doesn't exist
    }
    this.oauth2Client = null;
  }

  private async loadTokens(): Promise<Credentials | null> {
    for (const tokPath of [this.tokenPath, path.join(this.legacyConfigDir, 'tokens.json')]) {
      try {
        const data = await fs.readFile(tokPath, 'utf-8');
        return JSON.parse(data) as Credentials;
      } catch {
        // Ignore
      }
    }
    return null;
  }

  private async saveTokens(tokens: Credentials): Promise<void> {
    await fs.mkdir(this.configDir, { recursive: true });
    await fs.writeFile(this.tokenPath, JSON.stringify(tokens, null, 2), { mode: 0o600 });
  }
}

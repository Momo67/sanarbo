import { describe, it, expect, vi, afterEach } from 'vitest';

// config.js computes BACKEND_URL when it is imported: import it again for each environment
const loadConfig = async ({ nodeEnv, backendUrl }) => {
  vi.resetModules();
  vi.stubEnv('NODE_ENV', nodeEnv);
  vi.stubEnv('VITE_BACKEND_URL', backendUrl);
  return import('../config.js');
};

describe('BACKEND_URL', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses VITE_BACKEND_URL in dev', async () => {
    const { BACKEND_URL } = await loadConfig({ nodeEnv: 'development', backendUrl: 'http://localhost:9998' });

    expect(BACKEND_URL).toBe('http://localhost:9998');
  });

  it('falls back to localhost:9999 in dev without VITE_BACKEND_URL', async () => {
    const { BACKEND_URL, DEV_BACKEND_URL } = await loadConfig({ nodeEnv: 'development', backendUrl: '' });

    expect(BACKEND_URL).toBe(DEV_BACKEND_URL);
    expect(DEV_BACKEND_URL).toBe('http://localhost:9999');
  });

  it('uses the page origin in production, whatever VITE_BACKEND_URL says', async () => {
    const { BACKEND_URL } = await loadConfig({ nodeEnv: 'production', backendUrl: 'https://elsewhere.example' });

    expect(BACKEND_URL).toBe(window.location.origin);
  });
});

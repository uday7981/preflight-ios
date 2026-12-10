export interface HttpResult {
  url: string;
  finalUrl: string;
  status: number;
  ok: boolean;
  /** Visible text with tags stripped, for content checks. */
  text: string;
  error?: string;
  ms: number;
}

export type Http = (url: string) => Promise<HttpResult>;

/** A cached fetcher with a timeout and a browser-like UA (some sites block bots, Apple's reviewer uses Safari). */
export function makeHttp(timeoutMs = 15_000): Http {
  const cache = new Map<string, Promise<HttpResult>>();
  return (url: string) => {
    let p = cache.get(url);
    if (!p) {
      p = fetchOnce(url, timeoutMs);
      cache.set(url, p);
    }
    return p;
  };
}

async function fetchOnce(url: string, timeoutMs: number): Promise<HttpResult> {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
        Accept: 'text/html,application/xhtml+xml,*/*',
      },
    });
    const body = await res.text();
    return { url, finalUrl: res.url, status: res.status, ok: res.ok, text: visibleText(body), ms: Date.now() - started };
  } catch (e) {
    return { url, finalUrl: url, status: 0, ok: false, text: '', error: (e as Error).message, ms: Date.now() - started };
  }
}

export function visibleText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

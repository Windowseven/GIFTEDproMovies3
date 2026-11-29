import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Counter, Rate } from 'k6/metrics';
import { browser } from 'k6/browser';

const FRONTEND_URL = __ENV.FRONTEND_URL || 'http://127.0.0.1:3000';
const BACKEND_URL = __ENV.BACKEND_URL || 'http://127.0.0.1:8001';
const RUN_BROWSER = (__ENV.RUN_BROWSER || 'true') === 'true';

// Custom Grafana k6 Metrics
const ssrHtmlDuration = new Trend('gpm_ssr_html_duration_ms', true);
const catalogApiDuration = new Trend('gpm_catalog_api_duration_ms', true);
const homepageApiCalls = new Trend('gpm_browser_home_api_calls', false);
const homepage401Count = new Trend('gpm_browser_home_401_errors', false);
const moviesPageApiCalls = new Trend('gpm_browser_movies_api_calls', false);
const moviesPage401Count = new Trend('gpm_browser_movies_401_errors', false);
const browserHomeLoadMs = new Trend('gpm_browser_home_interactive_ms', true);
const browserTransferredBytes = new Trend('gpm_browser_home_transfer_bytes', false);
const catalogCacheHeaderRate = new Rate('gpm_catalog_cache_header_rate');
const compressionRate = new Rate('gpm_http_compression_rate');
const apiPayloadBytes = new Trend('gpm_catalog_api_wire_bytes', false);
const failedChecks = new Counter('gpm_failed_checks');

export const options = {
  scenarios: RUN_BROWSER
    ? {
        api_and_ssr_load: {
          executor: 'constant-vus',
          exec: 'apiAndSsrLoad',
          vus: 8,
          duration: '12s',
        },
        browser_real_load: {
          executor: 'per-vu-iterations',
          exec: 'browserRealLoad',
          vus: 1,
          iterations: 3,
          startTime: '1s',
          options: {
            browser: {
              type: 'chromium',
            },
          },
        },
      }
    : {
        api_and_ssr_load: {
          executor: 'constant-vus',
          exec: 'apiAndSsrLoad',
          vus: 8,
          duration: '12s',
        },
      },
};

export function apiAndSsrLoad() {
  const headers = {
    'Accept-Encoding': 'gzip, deflate, br',
  };

  // 1. Storefront SSR HTML routes
  for (const path of ['/', '/movies', '/categories', '/djs']) {
    const res = http.get(`${FRONTEND_URL}${path}`, { headers });
    ssrHtmlDuration.add(res.timings.duration);
    const enc = (res.headers['Content-Encoding'] || res.headers['content-encoding'] || '').toLowerCase();
    compressionRate.add(enc.includes('gzip') || enc.includes('br'));
    const ok = check(res, {
      [`SSR ${path} status 200`]: (r) => r.status === 200,
    });
    if (!ok) failedChecks.add(1);
  }

  // 2. Public Catalog JSON APIs (direct backend)
  for (const apiPath of [
    '/api/v1/catalog/titles?type=movie&limit=40',
    '/api/v1/catalog/taxonomies',
  ]) {
    const res = http.get(`${BACKEND_URL}${apiPath}`, { headers });
    catalogApiDuration.add(res.timings.duration);
    const cc = (res.headers['Cache-Control'] || res.headers['cache-control'] || '').toLowerCase();
    catalogCacheHeaderRate.add(cc.includes('public') && cc.includes('max-age'));
    const enc = (res.headers['Content-Encoding'] || res.headers['content-encoding'] || '').toLowerCase();
    compressionRate.add(enc.includes('gzip') || enc.includes('br'));
    const contentLength = parseInt(
      res.headers['Content-Length'] || res.headers['content-length'] || `${(res.body || '').length}`,
      10,
    );
    apiPayloadBytes.add(isNaN(contentLength) ? 0 : contentLength);
    const ok = check(res, {
      [`API ${apiPath} status 200`]: (r) => r.status === 200,
    });
    if (!ok) failedChecks.add(1);
  }

  sleep(0.2);
}

export async function browserRealLoad() {
  const context = await browser.newContext();
  const page = await context.newPage();

  let homeApiCount = 0;
  let home401s = 0;
  let homeTransfer = 0;
  let currentPhase = 'home';
  let moviesApiCount = 0;
  let movies401s = 0;

  page.on('response', (res) => {
    const url = res.url();
    const status = res.status();
    const headers = res.headers();
    const lenHeader = headers['content-length'] || headers['Content-Length'];
    const byteSize = lenHeader ? parseInt(lenHeader, 10) : 0;

    if (currentPhase === 'home' && !isNaN(byteSize)) {
      homeTransfer += byteSize;
    }

    if (url.includes('/api/v1/')) {
      if (currentPhase === 'home') {
        homeApiCount += 1;
        if (status === 401) home401s += 1;
      } else if (currentPhase === 'movies') {
        moviesApiCount += 1;
        if (status === 401) movies401s += 1;
      }
    }
  });

  try {
    // 1. Measure real homepage load
    const startMs = Date.now();
    await page.goto(`${FRONTEND_URL}/`, { waitUntil: 'networkidle' });
    const elapsedMs = Date.now() - startMs;

    browserHomeLoadMs.add(elapsedMs);
    homepageApiCalls.add(homeApiCount);
    homepage401Count.add(home401s);
    browserTransferredBytes.add(homeTransfer);

    // 2. Measure /movies catalog page load
    currentPhase = 'movies';
    await page.goto(`${FRONTEND_URL}/movies`, { waitUntil: 'networkidle' });
    moviesPageApiCalls.add(moviesApiCount);
    moviesPage401Count.add(movies401s);
  } finally {
    await page.close();
    await context.close();
  }
}

export function handleSummary(data) {
  const summaryPath = __ENV.SUMMARY_OUT;
  const result = {};
  if (summaryPath) {
    result[summaryPath] = JSON.stringify(data, null, 2);
  }
  return result;
}

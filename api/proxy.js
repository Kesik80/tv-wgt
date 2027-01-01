// Прокси только для страницы генератора (тот же домен), только публичные http/https-адреса.
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

const blocked = new BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
 ['172.16.0.0', 12], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]
  .forEach(([ip, bits]) => blocked.addSubnet(ip, bits, 'ipv4'));

// IPv6: пропускаем только глобальные адреса 2000::/3
const global6 = new BlockList();
global6.addSubnet('2000::', 3, 'ipv6');

const MAX_BYTES = 4 * 1024 * 1024;

function fromOwnPage(req) {
  const site = req.headers['sec-fetch-site'];
  if (site) return site === 'same-origin';
  // старые браузеры без Sec-Fetch-Site
  try {
    return new URL(req.headers.origin || req.headers.referer).host === req.headers.host;
  } catch { return false; }
}

async function checkTarget(url) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.port && url.port !== '80' && url.port !== '443') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const list = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true });
  return list.length > 0 && list.every(({ address, family }) =>
    family === 4 ? !blocked.check(address, 'ipv4') : global6.check(address, 'ipv6'));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') { res.status(405).send('Method not allowed'); return; }
  if (!fromOwnPage(req)) { res.status(403).send('Forbidden'); return; }

  try {
    let url = new URL(req.query.url);
    const signal = AbortSignal.timeout(9000);
    let r;
    // редиректы проходим вручную, чтобы проверить каждый адрес
    for (let hop = 0; ; hop++) {
      if (hop > 5 || !(await checkTarget(url))) { res.status(400).send('Address not allowed'); return; }
      r = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7'
        },
        redirect: 'manual',
        signal
      });
      const next = r.status >= 300 && r.status < 400 && r.headers.get('location');
      if (!next) break;
      url = new URL(next, url);
    }

    const chunks = [];
    let size = 0;
    for await (const chunk of r.body || []) {
      size += chunk.length;
      if (size > MAX_BYTES) { res.status(413).send('Page too large'); return; }
      chunks.push(chunk);
    }

    res.status(r.status);
    const ct = r.headers.get('content-type');
    if (ct) res.setHeader('Content-Type', ct);
    // чужой HTML не должен исполняться на нашем домене
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(Buffer.concat(chunks));
  } catch (e) {
    res.status(502).send('Proxy error');
  }
}

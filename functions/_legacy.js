// 301-redirects URLs of the legacy www.netigate.com site to their new pages.
import { ITEMS, SECTIONS } from './_legacy-map.js';

const LANG_PREFIX = { en: '/en', cn: '/zh-CN' };

export function legacyRedirect(request) {
  const url = new URL(request.url);
  let path = decodeURIComponent(url.pathname).replace(/\/+$/, '').toLowerCase();
  let prefix = '';
  const lm = path.match(/^\/(en|cn)(\/.*)$/);
  if (lm) { prefix = LANG_PREFIX[lm[1]]; path = lm[2]; }
  const p = path.replace(/^\//, '');
  let m, key = null;
  if ((m = p.match(/^(solution-product|product)\/[^/]+\/(no\.[^/]+)/))) key = `${m[1]}/${m[2]}`;
  else if ((m = p.match(/^software-service-info\/software-service\/(\d+)/))) key = `software/${m[1]}`;
  else if ((m = p.match(/^service\/[^/]+\/(\d+)/))) key = `service/${m[1]}`;
  else if ((m = p.match(/^info\/news\/(\d+)/))) key = `news/${m[1]}`;
  else if ((m = p.match(/^about\/([a-z0-9-]+)/)) && m[1] !== 'about-tangram') key = `about/${m[1]}`;
  let target = (key && ITEMS[key]) || SECTIONS[p];
  if (!target) {
    // fall back to the closest section
    const top = p.split('/')[0];
    target = SECTIONS[top] || '/';
  }
  return Response.redirect(url.origin + (prefix + target).replace('//', '/'), 301);
}
export const onRequest = ({ request }) => legacyRedirect(request);

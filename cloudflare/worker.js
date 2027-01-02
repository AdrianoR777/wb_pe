// Sirve la web desde Cloudflare. Los archivos se suben con: npx wrangler deploy
import manifestJSON from '__STATIC_CONTENT_MANIFEST';

const manifest = JSON.parse(manifestJSON);
const TYPES = {
  html: 'text/html; charset=utf-8', txt: 'text/plain; charset=utf-8', xml: 'application/xml; charset=utf-8',
  webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4'
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Una sola dirección para Google: www y la copia de workers.dev llevan al dominio.
    if (url.hostname === 'www.wbweb.site' || url.hostname === 'wbweb.trjospuntocom.workers.dev') {
      url.hostname = 'wbweb.site';
      return Response.redirect(url.href, 301);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Método no permitido', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const key = Object.hasOwn(manifest, path) ? manifest[path] : null;
    if (!key) return new Response('Página no encontrada', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

    const type = TYPES[path.split('.').pop()] || 'application/octet-stream';
    const headers = new Headers({
      'Content-Type': type,
      'Cache-Control': type.startsWith('text/html') ? 'public, max-age=0, must-revalidate' : 'public, max-age=86400',
      'ETag': `"${key}"`,
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    if (request.headers.get('If-None-Match')?.replace(/^W\//, '') === `"${key}"`) return new Response(null, { status: 304, headers });

    // La clave cambia con el contenido, así que se puede guardar en caché sin riesgo.
    const body = await env.__STATIC_CONTENT.get(key, { type: 'arrayBuffer', cacheTtl: 86400 });
    if (!body) return new Response('Archivo no disponible', { status: 503 });
    const size = body.byteLength;
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
    if (range && (range[1] || range[2])) {
      const start = range[1] ? +range[1] : Math.max(0, size - +range[2]);
      const end = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1;
      if (start > end || start >= size) {
        headers.set('Content-Range', `bytes */${size}`);
        return new Response(null, { status: 416, headers });
      }
      headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
      return new Response(request.method === 'HEAD' ? null : body.slice(start, end + 1), { status: 206, headers });
    }
    return new Response(request.method === 'HEAD' ? null : body, { headers });
  }
};

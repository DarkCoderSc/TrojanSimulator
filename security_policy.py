"""Shared browser boundaries for the local reader and generated static deployment."""

META_CSP = "; ".join((
    "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'",
    "script-src-attr 'none'", "worker-src 'self'",
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
    "font-src 'self'", "connect-src 'self'", "frame-src 'self'",
    "media-src 'self' blob:", "object-src 'none'", "base-uri 'none'",
    "form-action 'none'",
))
CSP = META_CSP + "; frame-ancestors 'self'"
MEDIA_DOCUMENTS = frozenset((
    '/projects/subseven/2.2/', '/projects/subseven/2.2/index.html',
    '/projects/subseven/2.2/desktop/', '/projects/subseven/2.2/desktop/index.html',
))


def response_headers(path):
    path = '/' + path.lstrip('/')
    device = '(self)' if path in MEDIA_DOCUMENTS else '()'
    return {
        'Content-Security-Policy': CSP,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'SAMEORIGIN',
        'Permissions-Policy': ', '.join((
            f'camera={device}', f'microphone={device}', f'geolocation={device}',
            'display-capture=()', 'payment=()', 'usb=()', 'serial=()',
            'hid=()', 'bluetooth=()', 'clipboard-read=()',
        )),
        'Cache-Control': 'no-cache',
    }


def hosting_headers():
    """Cloudflare/Sites static _headers; meta CSP remains the portable fallback."""
    lines = ['/*']
    lines.extend('  ' + key + ': ' + value for key, value in response_headers('/').items())
    for path in sorted(MEDIA_DOCUMENTS):
        lines += ['', path, '  ! Permissions-Policy',
                  '  Permissions-Policy: ' + response_headers(path)['Permissions-Policy']]
    return '\n'.join(lines) + '\n'

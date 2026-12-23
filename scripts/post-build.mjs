// Post-build: copy the favicon to the static-assets root (`dist/client/`), because browsers and
// Google ask for it at the host root (wrangler.jsonc `routes`).
import { mkdir, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const DIST = new URL('../dist/client/', import.meta.url);

if (!existsSync(DIST)) {
	await mkdir(DIST, { recursive: true });
}

// robots.txt is not a static file: EmDash serves /robots.txt from the admin's Settings → SEO
// (custom robots.txt, "Disallow AI training"), see docs/CMS.md#seo-and-robotstxt.

const BUILT_FAVICON_ICO = new URL('blog/favicon.ico', DIST);
if (existsSync(BUILT_FAVICON_ICO)) {
	await copyFile(BUILT_FAVICON_ICO, new URL('favicon.ico', DIST));
	console.log(
		'post-build: copied dist/client/blog/favicon.ico to dist/client/favicon.ico (host-root)',
	);
} else {
	console.warn('post-build: dist/client/blog/favicon.ico not found — skipping host-root copy');
}

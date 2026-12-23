import assert from 'node:assert/strict';
import { decide, pageCacheKey } from '../src/lib/gate.ts';

const HOSTS = { publicHost: 'example.com', adminHost: 'blog.example.com' };
const RENDER = { action: 'render' };
const NOT_FOUND = { action: 'notFound' };
const redirect = (location) => ({ action: 'redirect', location });
const on =
	(host) =>
	(path, method = 'GET') =>
		decide(new URL(`https://${host}${path}`), method, HOSTS);
const site = on(HOSTS.publicHost);
const admin = on(HOSTS.adminHost);
const other = on('abc-blog.example.workers.dev');

// The public host: the blog, and from the CMS only images and comments.
for (const path of ['/blog', '/blog/en/', '/blog/en/posts/a/?_preview=x', '/robots.txt']) {
	assert.deepEqual(site(path), RENDER, path);
}
assert.deepEqual(site('/blog/api/subscribe', 'POST'), RENDER);
assert.deepEqual(site('/_emdash/api/media/file/a.png'), RENDER);
assert.deepEqual(site('/_emdash/api/comments/posts/1', 'POST'), RENDER);
assert.deepEqual(site('/_emdash/admin'), redirect('https://blog.example.com/_emdash/admin'));
assert.deepEqual(
	site('/_emdash/admin/login?redirect=%2F_emdash%2Fadmin'),
	redirect('https://blog.example.com/_emdash/admin/login?redirect=%2F_emdash%2Fadmin'),
);
for (const path of [
	'/_emdash',
	'/_emdash/api/setup',
	'/_emdash/api/auth/passkey/options',
	'/_emdash/api/media',
	'/_emdash/api/media/file/../../content/posts',
	'/_emdash/api/media/file/%2e%2e/%2e%2e/content/posts',
	'/_emdash/api/media/file/..%2f..%2fcontent/posts',
	'/_emdash/api/commentsx',
	'/_emdash/administrator',
	'/%5Femdash/api/content/posts',
	'/%255Femdash/api/content/posts',
	'//_emdash/api/content/posts',
	'/_EMDASH/api/content/posts',
]) {
	assert.deepEqual(site(path), NOT_FOUND, path);
}
assert.deepEqual(site('/_emdash/admin', 'POST'), NOT_FOUND);
assert.deepEqual(site('/_emdash/api/mcp', 'POST'), NOT_FOUND);

// The admin host: the CMS and previews. The rest is on the public host.
for (const path of ['/_emdash/admin', '/_emdash/api/content/posts', '/blog/en/?_preview=x']) {
	assert.deepEqual(admin(path), RENDER, path);
}
assert.deepEqual(admin('/_emdash/api/mcp', 'POST'), RENDER);
assert.deepEqual(admin('/.well-known/oauth-protected-resource'), RENDER);
assert.deepEqual(admin('/'), redirect('/_emdash/admin'));
assert.deepEqual(admin('/blog/en/?a=1'), redirect('https://example.com/blog/en/?a=1'));
assert.deepEqual(admin('/robots.txt'), redirect('https://example.com/robots.txt'));
assert.deepEqual(admin('/blog/api/subscribe', 'POST'), NOT_FOUND);

// Local runs and preview URLs: one host for everything.
assert.deepEqual(other('/'), redirect('/blog/en/'));
assert.deepEqual(other('/_emdash/admin'), RENDER);
assert.deepEqual(other('/blog/en/'), RENDER);

assert.notEqual(
	pageCacheKey(new URL('https://example.com/blog/en/')),
	pageCacheKey(new URL('https://blog.example.com/blog/en/')),
);

console.log('gate tests passed');

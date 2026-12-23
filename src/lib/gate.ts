/**
 * What each host serves. One Worker answers on two hosts: the blog pages on the public host and
 * the EmDash admin on its own host (docs/DNS-ROUTING.md). `src/worker.ts` applies the answer of
 * `decide()`.
 */

export interface Hosts {
	publicHost: string;
	adminHost: string;
}

export type Decision =
	{ action: 'render' } | { action: 'redirect'; location: string } | { action: 'notFound' };

const HOME_PATH = '/blog/en/';
const CMS_PATH = '/_emdash';
const ADMIN_PATH = `${CMS_PATH}/admin`;
/** What blog pages load from the CMS: images, comments and likes. */
const PUBLIC_CMS_PREFIXES = [`${CMS_PATH}/api/media/file/`, `${CMS_PATH}/api/comments/`];
/** Where AI chats learn how to sign in to the MCP server of the CMS. */
const OAUTH_PREFIX = '/.well-known/oauth-';
const PREVIEW_PARAM = '_preview';
const SAFE_METHODS = ['GET', 'HEAD'];

export function decide(url: URL, method: string, { publicHost, adminHost }: Hosts): Decision {
	const path = normalizePath(url.pathname);
	const isCms = isInside(path, CMS_PATH);
	const isRead = SAFE_METHODS.includes(method);
	const sameOn = (host: string): Decision => ({
		action: 'redirect',
		location: `https://${host}${url.pathname}${url.search}`,
	});

	if (url.hostname === adminHost) {
		if (path === '/') return { action: 'redirect', location: ADMIN_PATH };
		if (isCms || path.startsWith(OAUTH_PREFIX)) return { action: 'render' };
		if (!isRead) return { action: 'notFound' };
		return url.searchParams.has(PREVIEW_PARAM) ? { action: 'render' } : sameOn(publicHost);
	}
	if (url.hostname === publicHost && isCms) {
		if (path.split('/').includes('..')) return { action: 'notFound' };
		if (PUBLIC_CMS_PREFIXES.some((prefix) => path.startsWith(prefix))) return { action: 'render' };
		return isRead && isInside(path, ADMIN_PATH) ? sameOn(adminHost) : { action: 'notFound' };
	}
	// Local runs and preview URLs have one host for the pages and the admin.
	return path === '/' ? { action: 'redirect', location: HOME_PATH } : { action: 'render' };
}

/** Workers Cache does not look at the host, so the key has to name it. */
export function pageCacheKey(url: URL): string {
	return url.host + url.pathname + url.search;
}

/** True for the path itself and for everything under it. */
function isInside(path: string, parent: string): boolean {
	return path === parent || path.startsWith(`${parent}/`);
}

/** The router decodes a path before it matches, so `/%5Femdash` has to count as `/_emdash` too. */
function normalizePath(pathname: string): string {
	let path = pathname;
	try {
		for (let previous = ''; previous !== path;) {
			previous = path;
			path = decodeURIComponent(path);
		}
	} catch {
		// Not a valid encoding: compare what was decoded so far.
	}
	return path.replace(/[\\/]+/g, '/').toLowerCase();
}

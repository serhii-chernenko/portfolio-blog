import { pageCacheKey } from './gate';

type PageFetcher = {
	fetch(request: Request, init: { cf: { cacheKey: string } }): Promise<Response>;
};

/**
 * Opens a page of this Worker through its cached entrypoint (`Site` in src/worker.ts), so the
 * answer comes from Workers Cache or goes into it, as for a visitor. Returns null outside workerd
 * (`pnpm dev`).
 */
export async function fetchOwnPage(url: URL, init?: RequestInit): Promise<Response | null> {
	let site: PageFetcher | undefined;
	try {
		const workers = await import('cloudflare:workers');
		site = (workers.exports as unknown as Record<string, PageFetcher | undefined>).Site;
	} catch {
		return null;
	}
	if (!site) return null;
	return site.fetch(new Request(url, init), { cf: { cacheKey: pageCacheKey(url) } });
}

// Worker entry: a gate that decides what each host serves (src/lib/gate.ts) in front of `Site`,
// which runs Astro, EmDash and EmDash's Cron Trigger handler.
import { WorkerEntrypoint } from 'cloudflare:workers';
import handler, { createScheduledHandler, PluginBridge } from '@emdash-cms/cloudflare/worker';
import { decide, pageCacheKey } from './lib/gate';

export { PluginBridge };

const astro = handler as {
	fetch: (...args: [Request, Env, ExecutionContext]) => Promise<Response>;
};
const scheduledHandler = createScheduledHandler();

/**
 * Renders everything, with Workers Cache on (wrangler.jsonc `exports`). A purge works only inside
 * the entrypoint that cached the page, so the admin and the cron job must run here too.
 */
export class Site extends WorkerEntrypoint<Env> {
	fetch(request: Request): Response | Promise<Response> {
		return astro.fetch(request, this.env, this.ctx);
	}

	/** Publishes scheduled entries and runs CMS maintenance. */
	async runSchedule(cron: string, scheduledTime: number): Promise<void> {
		await scheduledHandler({ cron, scheduledTime, noRetry() {} }, this.env, this.ctx);
	}
}

/** The gate. It is never cached, so no host can get a page of the other one. */
export default class extends WorkerEntrypoint<Env> {
	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		const { PUBLIC_HOST: publicHost, ADMIN_HOST: adminHost } = this.env;
		const decision = decide(url, request.method, { publicHost, adminHost });
		const response = await this.answer(decision, request, url);
		if (url.hostname !== adminHost) return response;

		const copy = await withAdminOrigin(response, url, `https://${publicHost}`);
		copy.headers.set('X-Robots-Tag', 'noindex, nofollow');
		return copy;
	}

	async scheduled(controller: ScheduledController): Promise<void> {
		await this.ctx.exports.Site.runSchedule(controller.cron, controller.scheduledTime);
	}

	private async answer(
		decision: ReturnType<typeof decide>,
		request: Request,
		url: URL,
	): Promise<Response> {
		switch (decision.action) {
			case 'render':
				return this.ctx.exports.Site.fetch(request, { cf: { cacheKey: pageCacheKey(url) } });
			case 'redirect':
				return new Response(null, {
					status: 302,
					headers: { Location: decision.location, 'Cache-Control': 'no-store' },
				});
			case 'notFound':
				return new Response('Not found', {
					status: 404,
					headers: { 'Cache-Control': 'no-store' },
				});
		}
	}
}

/**
 * EmDash knows one address, EMDASH_SITE_URL. It stays the public one, because passkeys belong to
 * it. AI chats that sign in to the MCP server need the address of the admin instead.
 */
async function withAdminOrigin(
	response: Response,
	url: URL,
	publicOrigin: string,
): Promise<Response> {
	const isDiscovery = url.pathname.startsWith('/.well-known/oauth-');
	const body = isDiscovery
		? (await response.text()).replaceAll(publicOrigin, url.origin)
		: response.body;
	const copy = new Response(body, response);
	const challenge = copy.headers.get('WWW-Authenticate');
	if (challenge) {
		copy.headers.set('WWW-Authenticate', challenge.replaceAll(publicOrigin, url.origin));
	}
	return copy;
}

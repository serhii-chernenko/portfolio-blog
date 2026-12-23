// Worker entry: the Astro handler plus EmDash's Cron Trigger handler, which publishes
// scheduled entries and runs CMS maintenance (wrangler.jsonc `triggers.crons`).
import { WorkerEntrypoint } from 'cloudflare:workers';
import handler, { createScheduledHandler, PluginBridge } from '@emdash-cms/cloudflare/worker';

export { PluginBridge };

const astro = handler as {
	fetch: (...args: [Request, Env, ExecutionContext]) => Promise<Response>;
};
const scheduledHandler = createScheduledHandler();

/**
 * The same handler under a name. Nothing calls it yet. It has to be live before a version that
 * calls it: while a deploy spreads, one version can call the entrypoint of the other one, and a
 * missing entrypoint answers 500.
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

export default {
	...handler,
	scheduled: scheduledHandler,
} satisfies ExportedHandler;

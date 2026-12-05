import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { prisma } from '$lib/server/db';
import { ensureAnalyticsSchema } from '$lib/server/analytics';
import {
	getAnalyticsDashboardData,
	type DateRangePreset
} from '$lib/server/analytics-dashboard';

const VALID_RANGES = new Set<DateRangePreset>(['today', '7d', '30d', '90d', 'all', 'custom']);

export const load: PageServerLoad = async ({ url }) => {
	const rawRange = (url.searchParams.get('range') || '7d') as DateRangePreset;
	const range: DateRangePreset = VALID_RANGES.has(rawRange) ? rawRange : '7d';

	const from = url.searchParams.get('from') || '';
	const to = url.searchParams.get('to') || '';
	const stationId = url.searchParams.get('station') || 'all';
	const country = url.searchParams.get('country') || 'all';
	const city = url.searchParams.get('city') || 'all';
	const device = url.searchParams.get('device') || 'all';
	const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);

	const analytics = await getAnalyticsDashboardData({
		range,
		from,
		to,
		stationId,
		country,
		city,
		device,
		page
	});

	return { analytics };
};

export const actions: Actions = {
	clearData: async ({ request, locals }) => {
		if (!locals.admin) return fail(401, { message: 'Unauthorized' });

		await ensureAnalyticsSchema();
		const formData = await request.formData();
		const mode = String(formData.get('mode') || 'older_90d');

		if (mode === 'all') {
			await prisma.analyticsPlay.deleteMany({});
			await prisma.analyticsSession.deleteMany({});
			return { success: true, cleared: 'all' };
		}

		const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
		await prisma.analyticsSession.deleteMany({
			where: { startedAt: { lt: cutoff } }
		});
		return { success: true, cleared: 'older_90d' };
	}
};

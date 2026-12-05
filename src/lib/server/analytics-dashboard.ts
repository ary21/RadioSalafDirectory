import type { Prisma } from '@prisma/client';
import { prisma } from '$lib/server/db';
import { ensureAnalyticsSchema } from '$lib/server/analytics';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const ACTIVE_WINDOW_MS = 90 * 1000; // 90 seconds

export type DateRangePreset = 'today' | '7d' | '30d' | '90d' | 'all' | 'custom';

export interface AnalyticsFilterParams {
	range: DateRangePreset;
	from: string;
	to: string;
	stationId: string;
	country: string;
	city: string;
	device: string;
	page: number;
}

function toWibDateString(date: Date): string {
	const wib = new Date(date.getTime() + WIB_OFFSET_MS);
	return wib.toISOString().slice(0, 10);
}

function startOfWibDayUtc(ymd: string): Date | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
	const d = new Date(`${ymd}T00:00:00.000+07:00`);
	return Number.isNaN(d.getTime()) ? null : d;
}

function endOfWibDayUtc(ymd: string): Date | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
	const d = new Date(`${ymd}T23:59:59.999+07:00`);
	return Number.isNaN(d.getTime()) ? null : d;
}

export function resolveDateRangeBounds(
	range: DateRangePreset,
	fromRaw: string,
	toRaw: string
): { startDate: Date | null; endDate: Date | null; effectiveFrom: string; effectiveTo: string } {
	const now = new Date();
	const todayYmd = toWibDateString(now);

	if (range === 'all') {
		return { startDate: null, endDate: null, effectiveFrom: '', effectiveTo: todayYmd };
	}

	if (range === 'custom') {
		const s = startOfWibDayUtc(fromRaw);
		const e = endOfWibDayUtc(toRaw);
		if (s && e && s <= e) {
			return { startDate: s, endDate: e, effectiveFrom: fromRaw, effectiveTo: toRaw };
		}
		if (s && !e) {
			return {
				startDate: s,
				endDate: endOfWibDayUtc(todayYmd),
				effectiveFrom: fromRaw,
				effectiveTo: todayYmd
			};
		}
	}

	const daysBack = range === 'today' ? 0 : range === '30d' ? 29 : range === '90d' ? 89 : 6;
	const endDate = endOfWibDayUtc(todayYmd)!;
	const startRef = new Date(now.getTime() - daysBack * 24 * 60 * 60 * 1000);
	const startYmd = toWibDateString(startRef);
	const startDate = startOfWibDayUtc(startYmd)!;

	return {
		startDate,
		endDate,
		effectiveFrom: startYmd,
		effectiveTo: todayYmd
	};
}

export async function getAdminQuickAnalytics() {
	await ensureAnalyticsSchema();

	const now = new Date();
	const activeSince = new Date(now.getTime() - ACTIVE_WINDOW_MS);
	const { startDate } = resolveDateRangeBounds('7d', '', '');

	const [sessions7d, plays7d, activeSessions, activePlays] = await Promise.all([
		prisma.analyticsSession.findMany({
			where: startDate ? { startedAt: { gte: startDate } } : undefined,
			select: { visitorId: true, durationSec: true }
		}),
		prisma.analyticsPlay.count({
			where: startDate ? { startedAt: { gte: startDate } } : undefined
		}),
		prisma.analyticsSession.count({
			where: { lastSeenAt: { gte: activeSince } }
		}),
		prisma.analyticsPlay.count({
			where: { lastSeenAt: { gte: activeSince } }
		})
	]);

	const uniqueVisitors7d = new Set(sessions7d.map((s) => s.visitorId)).size;
	const totalVisits7d = sessions7d.length;
	const avgDurationSec7d =
		totalVisits7d > 0
			? Math.round(sessions7d.reduce((acc, s) => acc + s.durationSec, 0) / totalVisits7d)
			: 0;

	return {
		uniqueVisitors7d,
		totalVisits7d,
		avgDurationSec7d,
		plays7d,
		liveVisitors: activeSessions,
		liveListeners: activePlays
	};
}

export async function getAnalyticsDashboardData(filters: AnalyticsFilterParams) {
	await ensureAnalyticsSchema();

	const { startDate, endDate, effectiveFrom, effectiveTo } = resolveDateRangeBounds(
		filters.range,
		filters.from,
		filters.to
	);

	const dateFilter: Prisma.DateTimeFilter | undefined =
		startDate || endDate
			? {
					...(startDate ? { gte: startDate } : {}),
					...(endDate ? { lte: endDate } : {})
				}
			: undefined;

	// Build base Where for dropdown options (scoped to date range)
	const dateScopedWhere: Prisma.AnalyticsSessionWhereInput = dateFilter
		? { startedAt: dateFilter }
		: {};

	// Build full Where for filtered sessions
	const sessionWhere: Prisma.AnalyticsSessionWhereInput = {
		...(dateFilter ? { startedAt: dateFilter } : {}),
		...(filters.country && filters.country !== 'all'
			? filters.country === '__unknown__'
				? { OR: [{ country: null }, { country: '' }] }
				: { country: filters.country }
			: {}),
		...(filters.city && filters.city !== 'all'
			? filters.city === '__unknown__'
				? { OR: [{ city: null }, { city: '' }] }
				: { city: filters.city }
			: {}),
		...(filters.device && filters.device !== 'all' ? { deviceType: filters.device } : {})
	};

	if (filters.stationId === 'played_any') {
		sessionWhere.plays = { some: {} };
	} else if (filters.stationId && filters.stationId !== 'all') {
		if (filters.stationId.startsWith('name:')) {
			const stationName = filters.stationId.slice(5);
			sessionWhere.plays = { some: { stationName } };
		} else {
			sessionWhere.plays = { some: { stationId: filters.stationId } };
		}
	}

	const playWhere: Prisma.AnalyticsPlayWhereInput = {
		session: sessionWhere,
		...(filters.stationId && filters.stationId !== 'all' && filters.stationId !== 'played_any'
			? filters.stationId.startsWith('name:')
				? { stationName: filters.stationId.slice(5) }
				: { stationId: filters.stationId }
			: {})
	};

	const activeSince = new Date(Date.now() - ACTIVE_WINDOW_MS);
	const pageSize = 25;
	const safePage = Math.max(1, filters.page || 1);

	const [
		allStations,
		dateScopedSessionsMeta,
		filteredSessions,
		filteredPlays,
		recentSessions,
		totalFilteredCount,
		activeSessionsNow,
		activePlaysNow
	] = await Promise.all([
		prisma.station.findMany({
			orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
			select: { id: true, name: true, city: true }
		}),
		prisma.analyticsSession.findMany({
			where: dateScopedWhere,
			select: { country: true, countryCode: true, city: true }
		}),
		prisma.analyticsSession.findMany({
			where: sessionWhere,
			select: {
				id: true,
				visitorId: true,
				country: true,
				countryCode: true,
				region: true,
				city: true,
				deviceType: true,
				browser: true,
				os: true,
				referrer: true,
				durationSec: true,
				listenDurationSec: true,
				startedAt: true,
				lastSeenAt: true
			}
		}),
		prisma.analyticsPlay.findMany({
			where: playWhere,
			select: {
				id: true,
				sessionId: true,
				visitorId: true,
				stationId: true,
				stationName: true,
				stationCity: true,
				durationSec: true,
				startedAt: true,
				lastSeenAt: true
			}
		}),
		prisma.analyticsSession.findMany({
			where: sessionWhere,
			orderBy: { startedAt: 'desc' },
			skip: (safePage - 1) * pageSize,
			take: pageSize,
			include: {
				plays: {
					orderBy: { startedAt: 'asc' },
					select: {
						id: true,
						stationId: true,
						stationName: true,
						durationSec: true,
						lastSeenAt: true
					}
				}
			}
		}),
		prisma.analyticsSession.count({ where: sessionWhere }),
		prisma.analyticsSession.findMany({
			where: { lastSeenAt: { gte: activeSince } },
			select: { id: true, visitorId: true, city: true, country: true }
		}),
		prisma.analyticsPlay.findMany({
			where: { lastSeenAt: { gte: activeSince } },
			select: { sessionId: true, stationName: true }
		})
	]);

	// Build filter option lists from date-scoped data
	const countryOptionsSet = new Map<string, { name: string; code: string | null; count: number }>();
	const cityOptionsSet = new Map<string, { name: string; country: string | null; count: number }>();

	for (const s of dateScopedSessionsMeta) {
		if (s.country) {
			const prev = countryOptionsSet.get(s.country);
			if (prev) prev.count += 1;
			else countryOptionsSet.set(s.country, { name: s.country, code: s.countryCode, count: 1 });
		}
		if (s.city) {
			const prev = cityOptionsSet.get(s.city);
			if (prev) prev.count += 1;
			else cityOptionsSet.set(s.city, { name: s.city, country: s.country, count: 1 });
		}
	}

	const availableCountries = Array.from(countryOptionsSet.values()).sort((a, b) => b.count - a.count);
	const availableCities = Array.from(cityOptionsSet.values()).sort((a, b) => b.count - a.count);

	// Summary KPIs
	const uniqueVisitorIds = new Set<string>();
	let totalWebDurationSec = 0;

	for (const s of filteredSessions) {
		uniqueVisitorIds.add(s.visitorId);
		totalWebDurationSec += s.durationSec;
	}

	const totalVisits = filteredSessions.length;
	const uniqueVisitors = uniqueVisitorIds.size;
	const avgWebDurationSec = totalVisits > 0 ? Math.round(totalWebDurationSec / totalVisits) : 0;

	const totalPlays = filteredPlays.length;
	const sessionsWithPlay = new Set(filteredPlays.map((p) => p.sessionId)).size;
	const uniqueListeners = new Set(filteredPlays.map((p) => p.visitorId)).size;
	const totalListenDurationSec = filteredPlays.reduce((acc, p) => acc + p.durationSec, 0);
	const avgListenDurationSec = totalPlays > 0 ? Math.round(totalListenDurationSec / totalPlays) : 0;
	const playConversionPct = totalVisits > 0 ? Math.round((sessionsWithPlay / totalVisits) * 100) : 0;

	// Station Breakdown ("Putar Stasiun Mana Aja")
	const stationMap = new Map<
		string,
		{
			key: string;
			stationId: string | null;
			name: string;
			city: string | null;
			plays: number;
			visitors: Set<string>;
			totalDurationSec: number;
			liveCount: number;
		}
	>();

	const liveStationCounts = new Map<string, number>();
	for (const lp of activePlaysNow) {
		liveStationCounts.set(lp.stationName, (liveStationCounts.get(lp.stationName) || 0) + 1);
	}

	for (const p of filteredPlays) {
		const key = p.stationId || `name:${p.stationName}`;
		let entry = stationMap.get(key);
		if (!entry) {
			entry = {
				key,
				stationId: p.stationId,
				name: p.stationName,
				city: p.stationCity,
				plays: 0,
				visitors: new Set(),
				totalDurationSec: 0,
				liveCount: liveStationCounts.get(p.stationName) || 0
			};
			stationMap.set(key, entry);
		}
		entry.plays += 1;
		entry.visitors.add(p.visitorId);
		entry.totalDurationSec += p.durationSec;
	}

	const topStations = Array.from(stationMap.values())
		.map((st) => ({
			key: st.key,
			stationId: st.stationId,
			name: st.name,
			city: st.city,
			plays: st.plays,
			uniqueListeners: st.visitors.size,
			totalDurationSec: st.totalDurationSec,
			avgDurationSec: st.plays > 0 ? Math.round(st.totalDurationSec / st.plays) : 0,
			sharePct: totalPlays > 0 ? Math.round((st.plays / totalPlays) * 100) : 0,
			liveCount: st.liveCount
		}))
		.sort((a, b) => b.plays - a.plays || b.totalDurationSec - a.totalDurationSec);

	// Location Breakdown ("Dari Mana Aja": Kota & Negara)
	const cityMap = new Map<
		string,
		{
			city: string;
			region: string | null;
			country: string | null;
			countryCode: string | null;
			visits: number;
			visitors: Set<string>;
			totalDurationSec: number;
		}
	>();

	const countryMap = new Map<
		string,
		{
			country: string;
			countryCode: string | null;
			visits: number;
			visitors: Set<string>;
			totalDurationSec: number;
		}
	>();

	const referrerMap = new Map<string, number>();
	const deviceMap = new Map<string, number>();
	const browserMap = new Map<string, number>();
	const osMap = new Map<string, number>();

	for (const s of filteredSessions) {
		const cityLabel = s.city || 'Tidak diketahui';
		const cKey = `${cityLabel}||${s.country || ''}`;
		let cEntry = cityMap.get(cKey);
		if (!cEntry) {
			cEntry = {
				city: cityLabel,
				region: s.region,
				country: s.country,
				countryCode: s.countryCode,
				visits: 0,
				visitors: new Set(),
				totalDurationSec: 0
			};
			cityMap.set(cKey, cEntry);
		}
		cEntry.visits += 1;
		cEntry.visitors.add(s.visitorId);
		cEntry.totalDurationSec += s.durationSec;

		const countryLabel = s.country || 'Tidak diketahui';
		let coEntry = countryMap.get(countryLabel);
		if (!coEntry) {
			coEntry = {
				country: countryLabel,
				countryCode: s.countryCode,
				visits: 0,
				visitors: new Set(),
				totalDurationSec: 0
			};
			countryMap.set(countryLabel, coEntry);
		}
		coEntry.visits += 1;
		coEntry.visitors.add(s.visitorId);
		coEntry.totalDurationSec += s.durationSec;

		const ref = s.referrer || 'Langsung (Direct)';
		referrerMap.set(ref, (referrerMap.get(ref) || 0) + 1);

		const dev = s.deviceType || 'desktop';
		deviceMap.set(dev, (deviceMap.get(dev) || 0) + 1);

		const br = s.browser || 'Lainnya';
		browserMap.set(br, (browserMap.get(br) || 0) + 1);

		const os = s.os || 'Lainnya';
		osMap.set(os, (osMap.get(os) || 0) + 1);
	}

	const topCities = Array.from(cityMap.values())
		.map((c) => ({
			city: c.city,
			region: c.region,
			country: c.country,
			countryCode: c.countryCode,
			visits: c.visits,
			uniqueVisitors: c.visitors.size,
			avgDurationSec: c.visits > 0 ? Math.round(c.totalDurationSec / c.visits) : 0,
			sharePct: totalVisits > 0 ? Math.round((c.visits / totalVisits) * 100) : 0
		}))
		.sort((a, b) => b.visits - a.visits)
		.slice(0, 15);

	const topCountries = Array.from(countryMap.values())
		.map((c) => ({
			country: c.country,
			countryCode: c.countryCode,
			visits: c.visits,
			uniqueVisitors: c.visitors.size,
			avgDurationSec: c.visits > 0 ? Math.round(c.totalDurationSec / c.visits) : 0,
			sharePct: totalVisits > 0 ? Math.round((c.visits / totalVisits) * 100) : 0
		}))
		.sort((a, b) => b.visits - a.visits)
		.slice(0, 12);

	const topReferrers = Array.from(referrerMap.entries())
		.map(([name, visits]) => ({
			name,
			visits,
			sharePct: totalVisits > 0 ? Math.round((visits / totalVisits) * 100) : 0
		}))
		.sort((a, b) => b.visits - a.visits)
		.slice(0, 8);

	const devices = Array.from(deviceMap.entries())
		.map(([type, visits]) => ({
			type,
			visits,
			sharePct: totalVisits > 0 ? Math.round((visits / totalVisits) * 100) : 0
		}))
		.sort((a, b) => b.visits - a.visits);

	const browsers = Array.from(browserMap.entries())
		.map(([name, visits]) => ({
			name,
			visits,
			sharePct: totalVisits > 0 ? Math.round((visits / totalVisits) * 100) : 0
		}))
		.sort((a, b) => b.visits - a.visits)
		.slice(0, 6);

	const operatingSystems = Array.from(osMap.entries())
		.map(([name, visits]) => ({
			name,
			visits,
			sharePct: totalVisits > 0 ? Math.round((visits / totalVisits) * 100) : 0
		}))
		.sort((a, b) => b.visits - a.visits)
		.slice(0, 6);

	// Time Series Chart (Hourly if single day, Daily otherwise)
	const isSingleDay =
		filters.range === 'today' ||
		(Boolean(effectiveFrom) && Boolean(effectiveTo) && effectiveFrom === effectiveTo);

	type TrendBucket = {
		key: string;
		label: string;
		visits: number;
		visitors: Set<string>;
		plays: number;
		listenMinutes: number;
	};

	const buckets = new Map<string, TrendBucket>();

	if (isSingleDay) {
		for (let h = 0; h < 24; h++) {
			const hh = String(h).padStart(2, '0');
			buckets.set(hh, {
				key: hh,
				label: `${hh}:00`,
				visits: 0,
				visitors: new Set(),
				plays: 0,
				listenMinutes: 0
			});
		}
		for (const s of filteredSessions) {
			const wib = new Date(s.startedAt.getTime() + WIB_OFFSET_MS);
			const hh = String(wib.getUTCHours()).padStart(2, '0');
			const b = buckets.get(hh);
			if (b) {
				b.visits += 1;
				b.visitors.add(s.visitorId);
			}
		}
		for (const p of filteredPlays) {
			const wib = new Date(p.startedAt.getTime() + WIB_OFFSET_MS);
			const hh = String(wib.getUTCHours()).padStart(2, '0');
			const b = buckets.get(hh);
			if (b) {
				b.plays += 1;
				b.listenMinutes += p.durationSec / 60;
			}
		}
	} else {
		// Pre-fill continuous dates when startDate & endDate are bounded (up to 92 days)
		if (startDate && endDate) {
			const diffDays = Math.round((endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000));
			if (diffDays >= 0 && diffDays <= 92) {
				for (let i = 0; i <= diffDays; i++) {
					const d = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000);
					const ymd = toWibDateString(d);
					const [, mm, dd] = ymd.split('-');
					buckets.set(ymd, {
						key: ymd,
						label: `${dd}/${mm}`,
						visits: 0,
						visitors: new Set(),
						plays: 0,
						listenMinutes: 0
					});
				}
			}
		}

		for (const s of filteredSessions) {
			const ymd = toWibDateString(s.startedAt);
			let b = buckets.get(ymd);
			if (!b) {
				const [, mm, dd] = ymd.split('-');
				b = {
					key: ymd,
					label: `${dd}/${mm}`,
					visits: 0,
					visitors: new Set(),
					plays: 0,
					listenMinutes: 0
				};
				buckets.set(ymd, b);
			}
			b.visits += 1;
			b.visitors.add(s.visitorId);
		}

		for (const p of filteredPlays) {
			const ymd = toWibDateString(p.startedAt);
			let b = buckets.get(ymd);
			if (!b) {
				const [, mm, dd] = ymd.split('-');
				b = {
					key: ymd,
					label: `${dd}/${mm}`,
					visits: 0,
					visitors: new Set(),
					plays: 0,
					listenMinutes: 0
				};
				buckets.set(ymd, b);
			}
			b.plays += 1;
			b.listenMinutes += p.durationSec / 60;
		}
	}

	const trend = Array.from(buckets.values())
		.sort((a, b) => a.key.localeCompare(b.key))
		.map((b) => ({
			key: b.key,
			label: b.label,
			visits: b.visits,
			uniqueVisitors: b.visitors.size,
			plays: b.plays,
			listenMinutes: Math.round(b.listenMinutes)
		}));

	const activeThresholdMs = activeSince.getTime();
	const formattedRecentSessions = recentSessions.map((s) => ({
		id: s.id,
		visitorShortId: s.visitorId.slice(0, 8),
		country: s.country,
		countryCode: s.countryCode,
		region: s.region,
		city: s.city,
		deviceType: s.deviceType,
		browser: s.browser,
		os: s.os,
		referrer: s.referrer,
		entryPath: s.entryPath,
		durationSec: s.durationSec,
		listenDurationSec: s.listenDurationSec,
		startedAt: s.startedAt.toISOString(),
		lastSeenAt: s.lastSeenAt.toISOString(),
		isOnline: s.lastSeenAt.getTime() >= activeThresholdMs,
		plays: s.plays.map((p) => ({
			id: p.id,
			stationId: p.stationId,
			stationName: p.stationName,
			durationSec: p.durationSec,
			isPlayingNow: p.lastSeenAt.getTime() >= activeThresholdMs
		}))
	}));

	return {
		filters: {
			...filters,
			effectiveFrom,
			effectiveTo,
			isSingleDay
		},
		options: {
			stations: allStations,
			countries: availableCountries,
			cities: availableCities
		},
		live: {
			onlineVisitors: new Set(activeSessionsNow.map((s) => s.visitorId)).size,
			onlineSessions: activeSessionsNow.length,
			activeListeners: new Set(activePlaysNow.map((p) => p.sessionId)).size
		},
		kpis: {
			uniqueVisitors,
			totalVisits,
			avgWebDurationSec,
			totalWebDurationSec,
			totalPlays,
			uniqueListeners,
			avgListenDurationSec,
			totalListenDurationSec,
			playConversionPct
		},
		trend,
		topStations,
		topCities,
		topCountries,
		topReferrers,
		devices,
		browsers,
		operatingSystems,
		recentSessions: formattedRecentSessions,
		pagination: {
			page: safePage,
			pageSize,
			totalItems: totalFilteredCount,
			totalPages: Math.max(1, Math.ceil(totalFilteredCount / pageSize))
		}
	};
}

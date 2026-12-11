import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { prisma } from '$lib/server/db';
import {
	clampDuration,
	ensureAnalyticsSchema,
	isLikelyBot,
	isValidTrackingId,
	normalizeReferrer,
	parseUserAgent,
	resolveVisitorGeo
} from '$lib/server/analytics';

interface IncomingPlay {
	playId?: unknown;
	stationId?: unknown;
	stationName?: unknown;
	stationCity?: unknown;
	durationSec?: unknown;
}

const CORS_HEADERS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
	'Access-Control-Allow-Headers': 'Content-Type, Accept'
};

export const OPTIONS: RequestHandler = async () => {
	return new Response(null, { status: 204, headers: CORS_HEADERS });
};

export const POST: RequestHandler = async (event) => {
	const ua = event.request.headers.get('user-agent');
	if (isLikelyBot(ua)) {
		return json({ ok: true, ignored: true }, { headers: CORS_HEADERS });
	}

	let body: Record<string, unknown>;
	try {
		const rawText = await event.request.text();
		if (!rawText || rawText.length > 16_384) {
			return json({ ok: false }, { status: 400, headers: CORS_HEADERS });
		}
		body = JSON.parse(rawText);
	} catch {
		return json({ ok: false }, { status: 400, headers: CORS_HEADERS });
	}

	const sessionId = body.sessionId;
	const visitorId = body.visitorId;
	if (!isValidTrackingId(sessionId) || !isValidTrackingId(visitorId)) {
		return json({ ok: false }, { status: 400, headers: CORS_HEADERS });
	}

	// Never track admin pages
	const entryPath =
		typeof body.entryPath === 'string' && body.entryPath.startsWith('/')
			? body.entryPath.slice(0, 120)
			: '/';
	if (entryPath.startsWith('/admin')) {
		return json({ ok: true, ignored: true }, { headers: CORS_HEADERS });
	}

	try {
		await ensureAnalyticsSchema();

		const now = new Date();
		const durationSec = clampDuration(body.durationSec);
		const listenDurationSec = clampDuration(body.listenDurationSec);

		const existingSession = await prisma.analyticsSession.findUnique({
			where: { id: sessionId },
			select: { id: true, durationSec: true, listenDurationSec: true }
		});

		if (existingSession) {
			await prisma.analyticsSession.update({
				where: { id: sessionId },
				data: {
					durationSec: Math.max(existingSession.durationSec, durationSec),
					listenDurationSec: Math.max(existingSession.listenDurationSec, listenDurationSec),
					lastSeenAt: now
				}
			});
		} else {
			const clientTz =
				typeof body.timezone === 'string' ? body.timezone.slice(0, 64) : null;
			const geo = await resolveVisitorGeo(event, clientTz);
			const uaInfo = parseUserAgent(ua);
			const referrer = normalizeReferrer(
				typeof body.referrer === 'string' ? body.referrer : null,
				event.url.hostname,
				Boolean(body.isPwa),
				Boolean(body.isExtension)
			);

			await prisma.analyticsSession.upsert({
				where: { id: sessionId },
				create: {
					id: sessionId,
					visitorId,
					country: geo.country,
					countryCode: geo.countryCode,
					region: geo.region,
					city: geo.city,
					timezone: geo.timezone,
					deviceType: uaInfo.deviceType,
					browser: uaInfo.browser,
					os: uaInfo.os,
					referrer,
					entryPath,
					durationSec,
					listenDurationSec,
					startedAt: now,
					lastSeenAt: now
				},
				update: {
					durationSec,
					listenDurationSec,
					lastSeenAt: now
				}
			});
		}

		// Record or update station plays
		if (Array.isArray(body.plays) && body.plays.length > 0) {
			const playsSlice = (body.plays as IncomingPlay[]).slice(0, 5);

			for (const item of playsSlice) {
				if (!isValidTrackingId(item.playId)) continue;
				const playId = item.playId;
				const playDuration = clampDuration(item.durationSec);
				const rawName =
					typeof item.stationName === 'string' ? item.stationName.trim().slice(0, 120) : '';
				if (!rawName) continue;

				const existingPlay = await prisma.analyticsPlay.findUnique({
					where: { id: playId },
					select: { id: true, durationSec: true }
				});

				if (existingPlay) {
					await prisma.analyticsPlay.update({
						where: { id: playId },
						data: {
							durationSec: Math.max(existingPlay.durationSec, playDuration),
							lastSeenAt: now
						}
					});
				} else {
					const candidateStationId =
						typeof item.stationId === 'string' && item.stationId.trim()
							? item.stationId.trim().slice(0, 64)
							: null;

					let validStationId: string | null = null;
					let canonicalName = rawName;
					let canonicalCity =
						typeof item.stationCity === 'string' && item.stationCity.trim()
							? item.stationCity.trim().slice(0, 80)
							: null;

					if (candidateStationId) {
						const stationRow = await prisma.station.findUnique({
							where: { id: candidateStationId },
							select: { id: true, name: true, city: true }
						});
						if (stationRow) {
							validStationId = stationRow.id;
							canonicalName = stationRow.name;
							canonicalCity = stationRow.city;
						}
					}

					await prisma.analyticsPlay.upsert({
						where: { id: playId },
						create: {
							id: playId,
							sessionId,
							visitorId,
							stationId: validStationId,
							stationName: canonicalName,
							stationCity: canonicalCity,
							durationSec: playDuration,
							startedAt: now,
							lastSeenAt: now
						},
						update: {
							durationSec: playDuration,
							lastSeenAt: now
						}
					});
				}
			}
		}

		return json({ ok: true }, { headers: CORS_HEADERS });
	} catch (err) {
		console.error('[api/analytics] Error recording analytics:', err);
		return json({ ok: false }, { status: 500, headers: CORS_HEADERS });
	}
};

import type { RequestEvent } from '@sveltejs/kit';
import { prisma } from '$lib/server/db';

declare global {
	// eslint-disable-next-line no-var
	var __analyticsSchemaReady__: Promise<void> | undefined;
}

interface GeoInfo {
	country: string | null;
	countryCode: string | null;
	region: string | null;
	city: string | null;
	timezone: string | null;
}

interface CachedGeo {
	geo: GeoInfo;
	expiresAt: number;
}

const geoCache = new Map<string, CachedGeo>();
const GEO_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const GEO_CACHE_MAX = 500;

const regionNamesId =
	typeof Intl !== 'undefined' && 'DisplayNames' in Intl
		? new Intl.DisplayNames(['id', 'en'], { type: 'region' })
		: null;

/**
 * Ensures AnalyticsSession and AnalyticsPlay tables & indexes exist on both
 * local SQLite and production Turso/libSQL even before manual SQL migrations run.
 */
export function ensureAnalyticsSchema(): Promise<void> {
	if (!globalThis.__analyticsSchemaReady__) {
		globalThis.__analyticsSchemaReady__ = (async () => {
			const statements = [
				`CREATE TABLE IF NOT EXISTS "AnalyticsSession" (
					"id" TEXT NOT NULL PRIMARY KEY,
					"visitorId" TEXT NOT NULL,
					"country" TEXT,
					"countryCode" TEXT,
					"region" TEXT,
					"city" TEXT,
					"timezone" TEXT,
					"deviceType" TEXT NOT NULL DEFAULT 'desktop',
					"browser" TEXT,
					"os" TEXT,
					"referrer" TEXT,
					"entryPath" TEXT NOT NULL DEFAULT '/',
					"durationSec" INTEGER NOT NULL DEFAULT 0,
					"listenDurationSec" INTEGER NOT NULL DEFAULT 0,
					"startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
					"lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
				)`,
				`CREATE TABLE IF NOT EXISTS "AnalyticsPlay" (
					"id" TEXT NOT NULL PRIMARY KEY,
					"sessionId" TEXT NOT NULL,
					"visitorId" TEXT NOT NULL,
					"stationId" TEXT,
					"stationName" TEXT NOT NULL,
					"stationCity" TEXT,
					"durationSec" INTEGER NOT NULL DEFAULT 0,
					"startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
					"lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
					CONSTRAINT "AnalyticsPlay_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AnalyticsSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
					CONSTRAINT "AnalyticsPlay_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station" ("id") ON DELETE SET NULL ON UPDATE CASCADE
				)`,
				`CREATE INDEX IF NOT EXISTS "AnalyticsSession_startedAt_idx" ON "AnalyticsSession"("startedAt")`,
				`CREATE INDEX IF NOT EXISTS "AnalyticsSession_visitorId_idx" ON "AnalyticsSession"("visitorId")`,
				`CREATE INDEX IF NOT EXISTS "AnalyticsSession_lastSeenAt_idx" ON "AnalyticsSession"("lastSeenAt")`,
				`CREATE INDEX IF NOT EXISTS "AnalyticsSession_country_idx" ON "AnalyticsSession"("country")`,
				`CREATE INDEX IF NOT EXISTS "AnalyticsSession_city_idx" ON "AnalyticsSession"("city")`,
				`CREATE INDEX IF NOT EXISTS "AnalyticsPlay_startedAt_idx" ON "AnalyticsPlay"("startedAt")`,
				`CREATE INDEX IF NOT EXISTS "AnalyticsPlay_stationId_idx" ON "AnalyticsPlay"("stationId")`,
				`CREATE INDEX IF NOT EXISTS "AnalyticsPlay_sessionId_idx" ON "AnalyticsPlay"("sessionId")`,
				`CREATE INDEX IF NOT EXISTS "AnalyticsPlay_visitorId_idx" ON "AnalyticsPlay"("visitorId")`
			];

			for (const sql of statements) {
				await prisma.$executeRawUnsafe(sql);
			}
		})().catch((err) => {
			globalThis.__analyticsSchemaReady__ = undefined;
			console.error('[analytics] Failed ensuring schema:', err);
		});
	}
	return globalThis.__analyticsSchemaReady__;
}

export function countryNameFromCode(code?: string | null, fallbackName?: string | null): string | null {
	const cleanCode = code?.trim().toUpperCase();
	if (cleanCode && /^[A-Z]{2}$/.test(cleanCode)) {
		try {
			const localized = regionNamesId?.of(cleanCode);
			if (localized && localized !== cleanCode) return localized;
		} catch {
			// Ignore invalid region code
		}
	}
	return fallbackName?.trim() || cleanCode || null;
}

function decodeHeaderValue(val: string | null): string | null {
	if (!val) return null;
	try {
		return decodeURIComponent(val).trim() || null;
	} catch {
		return val.trim() || null;
	}
}

function parseNetlifyGeoHeader(raw: string | null): GeoInfo | null {
	if (!raw) return null;
	try {
		const jsonStr = raw.trim().startsWith('{')
			? raw.trim()
			: Buffer.from(raw.trim(), 'base64').toString('utf8');
		const parsed = JSON.parse(jsonStr);
		if (!parsed || typeof parsed !== 'object') return null;

		const countryCode = parsed.country?.code ? String(parsed.country.code).toUpperCase() : null;
		const country = countryNameFromCode(countryCode, parsed.country?.name);
		const region = parsed.subdivision?.name ? String(parsed.subdivision.name).trim() : null;
		const city = parsed.city ? String(parsed.city).trim() : null;
		const timezone = parsed.timezone ? String(parsed.timezone).trim() : null;

		if (country || city || region) {
			return { country, countryCode, region, city, timezone };
		}
	} catch {
		// Ignore malformed header
	}
	return null;
}

function isPrivateOrLoopbackIp(ip: string | null): boolean {
	if (!ip) return true;
	const clean = ip.trim().toLowerCase();
	if (
		clean === '127.0.0.1' ||
		clean === '::1' ||
		clean === 'localhost' ||
		clean.startsWith('10.') ||
		clean.startsWith('192.168.') ||
		clean.startsWith('169.254.') ||
		clean.startsWith('fc') ||
		clean.startsWith('fd') ||
		clean.startsWith('fe80:')
	) {
		return true;
	}
	if (clean.startsWith('172.')) {
		const second = Number(clean.split('.')[1]);
		if (second >= 16 && second <= 31) return true;
	}
	return false;
}

function extractClientIp(event: RequestEvent): string | null {
	const h = event.request.headers;
	const candidates = [
		h.get('x-nf-client-connection-ip'),
		h.get('cf-connecting-ip'),
		h.get('x-real-ip'),
		h.get('x-forwarded-for')?.split(',')[0]
	];
	for (const c of candidates) {
		if (c && c.trim()) return c.trim();
	}
	try {
		return event.getClientAddress();
	} catch {
		return null;
	}
}

function inferGeoFromTimezone(tz?: string | null, isLocal = false): GeoInfo {
	const cleanTz = tz?.trim() || null;
	if (!cleanTz) {
		return {
			country: isLocal ? 'Indonesia' : null,
			countryCode: isLocal ? 'ID' : null,
			region: null,
			city: isLocal ? 'Lokal (Dev)' : null,
			timezone: null
		};
	}

	const tzMap: Record<string, { code: string; country: string; region: string; city: string }> = {
		'Asia/Jakarta': { code: 'ID', country: 'Indonesia', region: 'WIB', city: 'Jakarta / WIB' },
		'Asia/Pontianak': { code: 'ID', country: 'Indonesia', region: 'Kalimantan', city: 'Pontianak / WIB' },
		'Asia/Makassar': { code: 'ID', country: 'Indonesia', region: 'WITA', city: 'Makassar / WITA' },
		'Asia/Jayapura': { code: 'ID', country: 'Indonesia', region: 'WIT', city: 'Jayapura / WIT' },
		'Asia/Kuala_Lumpur': { code: 'MY', country: 'Malaysia', region: 'Malaysia', city: 'Kuala Lumpur' },
		'Asia/Singapore': { code: 'SG', country: 'Singapura', region: 'Singapura', city: 'Singapura' },
		'Asia/Riyadh': { code: 'SA', country: 'Arab Saudi', region: 'Arab Saudi', city: 'Riyadh' },
		'Asia/Dubai': { code: 'AE', country: 'Uni Emirat Arab', region: 'UEA', city: 'Dubai' },
		'Asia/Tokyo': { code: 'JP', country: 'Jepang', region: 'Jepang', city: 'Tokyo' },
		'Asia/Seoul': { code: 'KR', country: 'Korea Selatan', region: 'Korea Selatan', city: 'Seoul' },
		'Africa/Cairo': { code: 'EG', country: 'Mesir', region: 'Mesir', city: 'Kairo' },
		'Asia/Aden': { code: 'YE', country: 'Yaman', region: 'Yaman', city: 'Aden' }
	};

	const mapped = tzMap[cleanTz];
	if (mapped) {
		return {
			country: mapped.country,
			countryCode: mapped.code,
			region: mapped.region,
			city: isLocal ? `${mapped.city.split(' / ')[0]} (Lokal)` : mapped.city,
			timezone: cleanTz
		};
	}

	const parts = cleanTz.split('/');
	const fallbackCity = parts.length > 1 ? parts[parts.length - 1].replace(/_/g, ' ') : null;
	return {
		country: null,
		countryCode: null,
		region: parts[0] || null,
		city: isLocal && fallbackCity ? `${fallbackCity} (Lokal)` : fallbackCity,
		timezone: cleanTz
	};
}

export async function resolveVisitorGeo(
	event: RequestEvent,
	clientTimezone?: string | null
): Promise<GeoInfo> {
	const h = event.request.headers;

	// 1. Netlify Edge / Function Geo Header (x-nf-geo)
	const nfGeo = parseNetlifyGeoHeader(h.get('x-nf-geo'));
	if (nfGeo && (nfGeo.city || nfGeo.country)) {
		return {
			...nfGeo,
			timezone: nfGeo.timezone || clientTimezone || null
		};
	}

	// 2. Cloudflare / Vercel Geo Headers
	const edgeCountryCode = (
		h.get('cf-ipcountry') ||
		h.get('x-vercel-ip-country') ||
		h.get('x-country-code') ||
		''
	)
		.trim()
		.toUpperCase();
	const edgeCity = decodeHeaderValue(h.get('cf-ipcity') || h.get('x-vercel-ip-city'));
	const edgeRegion = decodeHeaderValue(h.get('cf-region') || h.get('x-vercel-ip-country-region'));

	if (edgeCountryCode && edgeCountryCode !== 'XX' && edgeCountryCode !== 'T1') {
		return {
			country: countryNameFromCode(edgeCountryCode),
			countryCode: edgeCountryCode,
			region: edgeRegion,
			city: edgeCity,
			timezone: clientTimezone || null
		};
	}

	// 3. Public IP Lookup (cached in memory)
	const ip = extractClientIp(event);
	const isLocal = isPrivateOrLoopbackIp(ip);

	if (ip && !isLocal) {
		const cached = geoCache.get(ip);
		if (cached && cached.expiresAt > Date.now()) {
			return {
				...cached.geo,
				timezone: cached.geo.timezone || clientTimezone || null
			};
		}

		try {
			const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
				signal: AbortSignal.timeout(1400),
				headers: { accept: 'application/json' }
			});
			if (res.ok) {
				const data = await res.json();
				if (data && data.success !== false) {
					const code = data.country_code ? String(data.country_code).toUpperCase() : null;
					const geo: GeoInfo = {
						country: countryNameFromCode(code, data.country),
						countryCode: code,
						region: data.region ? String(data.region).trim() : null,
						city: data.city ? String(data.city).trim() : null,
						timezone: data.timezone?.id || clientTimezone || null
					};
					if (geoCache.size >= GEO_CACHE_MAX) {
						const firstKey = geoCache.keys().next().value;
						if (firstKey) geoCache.delete(firstKey);
					}
					geoCache.set(ip, { geo, expiresAt: Date.now() + GEO_CACHE_TTL_MS });
					return geo;
				}
			}
		} catch {
			// Network restricted or timed out; fall back gracefully to timezone
		}
	}

	// 4. Timezone fallback
	return inferGeoFromTimezone(clientTimezone, isLocal);
}

export function isLikelyBot(ua: string | null): boolean {
	if (!ua) return false;
	return /bot|crawler|spider|crawling|headless|lighthouse|pagespeed|facebookexternalhit|whatsapp|telegrambot|twitterbot|slackbot|discordbot|preview|curl|wget|python-requests/i.test(
		ua
	);
}

export function parseUserAgent(uaRaw: string | null): {
	deviceType: 'mobile' | 'tablet' | 'desktop';
	browser: string;
	os: string;
} {
	const ua = uaRaw || '';

	let deviceType: 'mobile' | 'tablet' | 'desktop' = 'desktop';
	if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
		deviceType = 'tablet';
	} else if (/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
		deviceType = 'mobile';
	}

	let os = 'Lainnya';
	if (/android/i.test(ua)) os = 'Android';
	else if (/iPad|iPhone|iPod/i.test(ua)) os = 'iOS';
	else if (/Windows NT/i.test(ua)) os = 'Windows';
	else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
	else if (/Linux/i.test(ua)) os = 'Linux';

	let browser = 'Lainnya';
	if (/SamsungBrowser\//i.test(ua)) browser = 'Samsung Internet';
	else if (/EdgA?\//i.test(ua)) browser = 'Edge';
	else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
	else if (/Firefox\/|FxiOS\//i.test(ua)) browser = 'Firefox';
	else if (/Chrome\/|CriOS\//i.test(ua)) browser = 'Chrome';
	else if (/Safari\//i.test(ua)) browser = 'Safari';

	return { deviceType, browser, os };
}

export function normalizeReferrer(
	rawRef: string | null | undefined,
	ownHost: string,
	isPwa = false,
	isExtension = false
): string {
	if (isExtension || (rawRef && rawRef.startsWith('chrome-extension://'))) {
		return 'Chrome Extension';
	}
	if (isPwa) return 'Aplikasi PWA';
	if (!rawRef || !rawRef.trim()) return 'Langsung (Direct)';

	try {
		const url = new URL(rawRef);
		const host = url.hostname.replace(/^www\./i, '').toLowerCase();
		const cleanOwn = ownHost.replace(/^www\./i, '').toLowerCase();

		if (!host || host === cleanOwn || host === 'localhost' || host === '127.0.0.1') {
			return 'Langsung (Direct)';
		}
		if (host.includes('google.')) return 'Google';
		if (host.includes('whatsapp.') || host === 'wa.me') return 'WhatsApp';
		if (host.includes('t.me') || host.includes('telegram.')) return 'Telegram';
		if (host.includes('instagram.')) return 'Instagram';
		if (host.includes('facebook.') || host === 'fb.com' || host === 'm.facebook.com') return 'Facebook';
		if (host.includes('youtube.') || host === 'youtu.be') return 'YouTube';
		if (host === 'x.com' || host.includes('twitter.') || host === 't.co') return 'X / Twitter';
		if (host.includes('tiktok.')) return 'TikTok';
		if (host.includes('bing.')) return 'Bing';
		return host;
	} catch {
		return 'Langsung (Direct)';
	}
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{10,64}$/;

export function isValidTrackingId(val: unknown): val is string {
	return typeof val === 'string' && VALID_ID_RE.test(val);
}

export function clampDuration(val: unknown): number {
	const num = Number(val);
	if (!Number.isFinite(num) || num < 0) return 0;
	return Math.min(86400, Math.round(num));
}

import type { StationItem } from '$lib/stores/player.svelte';

const VISITOR_STORAGE_KEY = 'radiosalaf:visitorId';
const SESSION_STORAGE_KEY = 'radiosalaf:analyticsSession';
const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const HEARTBEAT_INTERVAL_SEC = 30;

interface StoredSession {
	id: string;
	lastActiveMs: number;
	durationSec: number;
	listenDurationSec: number;
	entryPath: string;
	referrer: string;
}

interface PlayRecord {
	playId: string;
	stationKey: string;
	stationId: string | null;
	stationName: string;
	stationCity: string | null;
	durationSec: number;
}

function generateTrackingId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID().replace(/-/g, '');
	}
	const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
	let out = '';
	for (let i = 0; i < 24; i++) {
		out += chars[Math.floor(Math.random() * chars.length)];
	}
	return out;
}

function isStandalonePwa(): boolean {
	if (typeof window === 'undefined') return false;
	return (
		window.matchMedia?.('(display-mode: standalone)').matches ||
		Boolean((window.navigator as any)?.standalone)
	);
}

class AnalyticsTracker {
	private initialized = false;
	private isPublicRoute = false;
	private currentPath = '/';

	private visitorId = '';
	private session: StoredSession | null = null;

	private activePlay: PlayRecord | null = null;
	private pendingFlushPlays: PlayRecord[] = [];
	private isCurrentlyPlayingAudio = false;

	private tickTimer: ReturnType<typeof setInterval> | null = null;
	private secondsSinceLastSync = 0;
	private syncInFlight = false;

	init(initialPathname: string) {
		if (typeof window === 'undefined') return;
		this.updateRoute(initialPathname);

		if (this.initialized) return;
		this.initialized = true;

		this.visitorId = this.loadOrCreateVisitorId();

		if (this.isPublicRoute) {
			this.ensureSession();
			this.flush(false);
		}

		this.tickTimer = setInterval(() => this.onSecondTick(), 1000);

		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'hidden') {
				this.persistSession();
				this.flush(true);
			} else if (this.isPublicRoute) {
				this.ensureSession();
			}
		});

		window.addEventListener('pagehide', () => {
			this.persistSession();
			this.flush(true);
		});
	}

	updateRoute(pathname: string) {
		this.currentPath = pathname || '/';
		const wasPublic = this.isPublicRoute;
		this.isPublicRoute = !this.currentPath.startsWith('/admin');

		if (!wasPublic && this.isPublicRoute && this.initialized) {
			this.ensureSession();
			this.flush(false);
		}
	}

	notifyStationPlaying(station: StationItem) {
		if (typeof window === 'undefined') return;
		this.isCurrentlyPlayingAudio = true;

		if (!this.isPublicRoute) return;
		this.ensureSession();

		const stationKey = station.id || station.streamUrl || station.name;
		if (this.activePlay && this.activePlay.stationKey === stationKey) {
			// Resuming after network buffer on same station — continue same playId
			return;
		}

		if (this.activePlay) {
			this.queueFinishedPlay(this.activePlay);
		}

		this.activePlay = {
			playId: generateTrackingId(),
			stationKey,
			stationId: station.id || null,
			stationName: station.name,
			stationCity: station.city ?? null,
			durationSec: 0
		};

		this.flush(false);
	}

	notifyPlaybackPausedOrStopped(endedPlaySession = true) {
		this.isCurrentlyPlayingAudio = false;
		if (!endedPlaySession) return;

		if (this.activePlay) {
			this.queueFinishedPlay(this.activePlay);
			this.activePlay = null;
			this.flush(false);
		}
	}

	private queueFinishedPlay(play: PlayRecord) {
		const idx = this.pendingFlushPlays.findIndex((p) => p.playId === play.playId);
		if (idx >= 0) {
			this.pendingFlushPlays[idx] = { ...play };
		} else {
			this.pendingFlushPlays.push({ ...play });
		}
		if (this.pendingFlushPlays.length > 4) {
			this.pendingFlushPlays.shift();
		}
	}

	private loadOrCreateVisitorId(): string {
		try {
			const existing = localStorage.getItem(VISITOR_STORAGE_KEY);
			if (existing && /^[a-zA-Z0-9_-]{10,64}$/.test(existing)) {
				return existing;
			}
			const created = generateTrackingId();
			localStorage.setItem(VISITOR_STORAGE_KEY, created);
			return created;
		} catch {
			return generateTrackingId();
		}
	}

	private ensureSession() {
		const now = Date.now();

		if (this.session) {
			if (now - this.session.lastActiveMs <= SESSION_IDLE_TIMEOUT_MS) {
				this.session.lastActiveMs = now;
				return;
			}
			// Idle timeout expired -> rotate session
			this.session = null;
			this.activePlay = null;
			this.pendingFlushPlays = [];
		}

		try {
			const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as StoredSession;
				if (
					parsed?.id &&
					/^[a-zA-Z0-9_-]{10,64}$/.test(parsed.id) &&
					now - (parsed.lastActiveMs || 0) <= SESSION_IDLE_TIMEOUT_MS
				) {
					this.session = {
						id: parsed.id,
						lastActiveMs: now,
						durationSec: Math.max(0, Number(parsed.durationSec) || 0),
						listenDurationSec: Math.max(0, Number(parsed.listenDurationSec) || 0),
						entryPath: parsed.entryPath || this.currentPath || '/',
						referrer: parsed.referrer || ''
					};
					this.persistSession();
					return;
				}
			}
		} catch {
			// Ignore sessionStorage errors
		}

		this.session = {
			id: generateTrackingId(),
			lastActiveMs: now,
			durationSec: 0,
			listenDurationSec: 0,
			entryPath: this.currentPath || '/',
			referrer: typeof document !== 'undefined' ? document.referrer || '' : ''
		};
		this.secondsSinceLastSync = 0;
		this.persistSession();
	}

	private persistSession() {
		if (!this.session) return;
		try {
			sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(this.session));
		} catch {
			// Ignore storage quota errors
		}
	}

	private onSecondTick() {
		if (typeof document === 'undefined') return;
		if (!this.isPublicRoute && !this.isCurrentlyPlayingAudio) return;

		const isVisible = document.visibilityState === 'visible';
		const isListening = this.isCurrentlyPlayingAudio && Boolean(this.activePlay);

		if (!isVisible && !isListening) return;

		this.ensureSession();
		if (!this.session) return;

		this.session.durationSec += 1;
		this.session.lastActiveMs = Date.now();

		if (isListening && this.activePlay) {
			this.session.listenDurationSec += 1;
			this.activePlay.durationSec += 1;
		}

		if (this.session.durationSec % 5 === 0) {
			this.persistSession();
		}

		this.secondsSinceLastSync += 1;
		if (this.secondsSinceLastSync >= HEARTBEAT_INTERVAL_SEC) {
			this.flush(false);
		}
	}

	flush(useBeacon = false) {
		if (typeof window === 'undefined' || !this.session || !this.visitorId) return;

		this.secondsSinceLastSync = 0;

		const playsPayload: Array<{
			playId: string;
			stationId: string | null;
			stationName: string;
			stationCity: string | null;
			durationSec: number;
		}> = [];

		for (const p of this.pendingFlushPlays) {
			playsPayload.push({
				playId: p.playId,
				stationId: p.stationId,
				stationName: p.stationName,
				stationCity: p.stationCity,
				durationSec: p.durationSec
			});
		}

		if (this.activePlay) {
			playsPayload.push({
				playId: this.activePlay.playId,
				stationId: this.activePlay.stationId,
				stationName: this.activePlay.stationName,
				stationCity: this.activePlay.stationCity,
				durationSec: this.activePlay.durationSec
			});
		}

		let timezone = '';
		try {
			timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
		} catch {
			// Ignore
		}

		const payload = JSON.stringify({
			sessionId: this.session.id,
			visitorId: this.visitorId,
			durationSec: this.session.durationSec,
			listenDurationSec: this.session.listenDurationSec,
			timezone,
			referrer: this.session.referrer,
			entryPath: this.session.entryPath,
			isPwa: isStandalonePwa(),
			plays: playsPayload
		});

		if (useBeacon && typeof navigator.sendBeacon === 'function') {
			try {
				const blob = new Blob([payload], { type: 'application/json' });
				const queued = navigator.sendBeacon('/api/analytics', blob);
				if (queued) {
					this.pendingFlushPlays = [];
					return;
				}
			} catch {
				// Fall through to fetch keepalive
			}
		}

		if (this.syncInFlight && !useBeacon) return;
		this.syncInFlight = true;
		const flushedIds = new Set(this.pendingFlushPlays.map((p) => p.playId));

		fetch('/api/analytics', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: payload,
			keepalive: useBeacon
		})
			.then((res) => {
				if (res.ok) {
					this.pendingFlushPlays = this.pendingFlushPlays.filter((p) => !flushedIds.has(p.playId));
				}
			})
			.catch(() => {
				// Ignore transient offline errors; next heartbeat will retry cumulative durations
			})
			.finally(() => {
				this.syncInFlight = false;
			});
	}
}

export const analytics = new AnalyticsTracker();

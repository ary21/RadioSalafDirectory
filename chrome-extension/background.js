// Manifest V3 Background Service Worker — Radio Sunnah Salafy
const PROD_BASE_URL = 'https://radiosunnah.ekonurarifin.my.id';
const LOCAL_BASE_URL = 'http://localhost:5173';
const STORAGE_KEY = 'radiosalaf_ext_state';

const FALLBACK_STATIONS = [
	{
		id: 'fallback-rodja',
		name: 'Radio Rodja',
		city: 'Cileungsi, Bogor',
		frequencyLabel: '756 AM',
		websiteUrl: 'https://www.radiorodja.com/',
		streamUrl: 'https://radioislamindonesia.com:7000/;',
		tags: 'kajian,sunnah'
	},
	{
		id: 'fallback-muslim',
		name: 'Radio Muslim Jogja',
		city: 'Yogyakarta',
		frequencyLabel: '1467 AM',
		websiteUrl: 'https://radiomuslim.com/',
		streamUrl: 'https://cp.phpmystream.com/radioSSLnew/s/75',
		tags: 'kajian,sunnah'
	}
];

let state = {
	stations: [],
	currentStation: null,
	status: 'idle', // 'idle' | 'loading' | 'playing' | 'paused' | 'error'
	soundStarted: false,
	errorMessage: '',
	volume: 1,
	muted: false,
	apiBaseUrl: PROD_BASE_URL,
	lastSyncedAt: null
};

let creatingOffscreen = null;
let stateLoadedPromise = null;

// Analytics state in background worker (continues counting even while popup is closed!)
let visitorId = '';
let analyticsSession = null;
let activePlay = null;
let pendingFlushPlays = [];
let secondsSinceSync = 0;

function generateId() {
	if (typeof crypto !== 'undefined' && crypto.randomUUID) {
		return crypto.randomUUID().replace(/-/g, '');
	}
	const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
	let out = '';
	for (let i = 0; i < 24; i++) out += chars[Math.floor(Math.random() * chars.length)];
	return out;
}

async function loadInitialState() {
	if (stateLoadedPromise) return stateLoadedPromise;
	stateLoadedPromise = (async () => {
		try {
			const stored = await chrome.storage.local.get([STORAGE_KEY, 'radiosalaf_visitor_id']);
			if (stored.radiosalaf_visitor_id) {
				visitorId = stored.radiosalaf_visitor_id;
			} else {
				visitorId = generateId();
				await chrome.storage.local.set({ radiosalaf_visitor_id: visitorId });
			}

			const saved = stored[STORAGE_KEY];
			if (saved && typeof saved === 'object') {
				if (Array.isArray(saved.stations) && saved.stations.length > 0) {
					state.stations = saved.stations;
				}
				if (saved.currentStation && saved.currentStation.streamUrl) {
					state.currentStation = saved.currentStation;
				}
				if (typeof saved.volume === 'number') {
					state.volume = Math.max(0, Math.min(1, saved.volume));
				}
				if (typeof saved.muted === 'boolean') {
					state.muted = saved.muted;
				}
				if (typeof saved.apiBaseUrl === 'string' && saved.apiBaseUrl) {
					state.apiBaseUrl = saved.apiBaseUrl;
				}
				state.lastSyncedAt = saved.lastSyncedAt || null;
			}

			if (!state.stations.length) {
				state.stations = FALLBACK_STATIONS;
			}
			if (!state.currentStation && state.stations.length > 0) {
				const playable = state.stations.find((s) => Boolean(s.streamUrl));
				state.currentStation = playable || state.stations[0];
			}

			// Verify if offscreen document is actually alive; if not, reset playing status to idle/paused
			const hasOffscreen = await hasOffscreenDocument();
			if (!hasOffscreen && (state.status === 'playing' || state.status === 'loading')) {
				state.status = 'idle';
				state.soundStarted = false;
			}
		} catch (err) {
			console.warn('[RadioSunnah] Failed loading stored state:', err);
		}
	})();
	return stateLoadedPromise;
}

async function persistState() {
	try {
		await chrome.storage.local.set({
			[STORAGE_KEY]: {
				stations: state.stations,
				currentStation: state.currentStation,
				volume: state.volume,
				muted: state.muted,
				apiBaseUrl: state.apiBaseUrl,
				lastSyncedAt: state.lastSyncedAt
			}
		});
	} catch {
		// Ignore quota errors
	}
}

function broadcastState() {
	updateBadge();
	chrome.runtime
		.sendMessage({
			type: 'PLAYER_STATE_UPDATED',
			state
		})
		.catch(() => {
			// Popup may be closed; safe to ignore
		});
}

function updateBadge() {
	try {
		if (state.status === 'playing') {
			chrome.action.setBadgeText({ text: 'LIVE' });
			chrome.action.setBadgeBackgroundColor({ color: '#2D8A60' });
			chrome.action.setTitle({
				title: `Sedang Diputar: ${state.currentStation?.name || 'Radio Sunnah'}`
			});
		} else if (state.status === 'loading') {
			chrome.action.setBadgeText({ text: '...' });
			chrome.action.setBadgeBackgroundColor({ color: '#0f766e' });
			chrome.action.setTitle({
				title: `Menghubungkan: ${state.currentStation?.name || 'Radio Sunnah'}`
			});
		} else if (state.status === 'error') {
			chrome.action.setBadgeText({ text: '!' });
			chrome.action.setBadgeBackgroundColor({ color: '#e11d48' });
			chrome.action.setTitle({ title: 'Radio Sunnah — Gangguan Stream' });
		} else {
			chrome.action.setBadgeText({ text: '' });
			chrome.action.setTitle({ title: 'Radio Sunnah Salafy — Klik untuk memutar' });
		}
	} catch {
		// Ignore badge API errors
	}
}

async function hasOffscreenDocument() {
	const offscreenUrl = chrome.runtime.getURL('offscreen.html');
	if ('getContexts' in chrome.runtime) {
		const contexts = await chrome.runtime.getContexts({
			contextTypes: ['OFFSCREEN_DOCUMENT'],
			documentUrls: [offscreenUrl]
		});
		return contexts.length > 0;
	}
	const matchedClients = await self.clients.matchAll();
	return matchedClients.some((c) => c.url === offscreenUrl);
}

async function ensureOffscreenDocument() {
	if (await hasOffscreenDocument()) return;
	if (creatingOffscreen) {
		await creatingOffscreen;
		return;
	}
	creatingOffscreen = chrome.offscreen.createDocument({
		url: 'offscreen.html',
		reasons: ['AUDIO_PLAYBACK'],
		justification: 'Memutar siaran langsung radio dakwah sunnah di latar belakang'
	});
	try {
		await creatingOffscreen;
	} finally {
		creatingOffscreen = null;
	}
}

// Parse stations from SvelteKit SSR HTML if /api/stations has not been deployed yet
function extractStationsFromSsrHtml(html) {
	try {
		const results = [];
		const regex = /\{[^{}]*streamUrl\s*:\s*"(https?:\/\/[^"]+)"[^{}]*\}/g;
		let match;
		while ((match = regex.exec(html)) !== null) {
			const block = match[0];
			const getField = (key) => {
				const m = block.match(new RegExp(`${key}\\s*:\\s*"([^"]*)"`));
				return m ? m[1] : null;
			};
			const name = getField('name');
			const streamUrl = getField('streamUrl');
			if (name && streamUrl) {
				results.push({
					id: getField('id') || `ssr-${results.length + 1}`,
					name,
					city: getField('city'),
					frequencyLabel: getField('frequencyLabel'),
					websiteUrl: getField('websiteUrl'),
					streamUrl,
					tags: getField('tags')
				});
			}
		}
		return results;
	} catch {
		return [];
	}
}

async function fetchStationsFromBase(baseUrl) {
	// 1. Official JSON API endpoint (/api/stations)
	try {
		const res = await fetch(`${baseUrl}/api/stations`, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(5000)
		});
		if (res.ok) {
			const data = await res.json();
			if (data && Array.isArray(data.stations) && data.stations.length > 0) {
				return data.stations;
			}
		}
	} catch {
		// Fall through
	}

	// 2. Fallback: extract embedded public stations from SSR homepage HTML
	try {
		const res = await fetch(`${baseUrl}/`, {
			headers: { accept: 'text/html' },
			signal: AbortSignal.timeout(5000)
		});
		if (res.ok) {
			const html = await res.text();
			const extracted = extractStationsFromSsrHtml(html);
			if (extracted.length > 0) return extracted;
		}
	} catch {
		// Fall through
	}

	return null;
}

async function syncStations() {
	await loadInitialState();

	const candidates = [PROD_BASE_URL, LOCAL_BASE_URL];
	for (const base of candidates) {
		const list = await fetchStationsFromBase(base);
		if (list && list.length > 0) {
			state.stations = list;
			state.apiBaseUrl = base;
			state.lastSyncedAt = new Date().toISOString();

			if (state.currentStation) {
				const updated = list.find(
					(s) =>
						s.id === state.currentStation.id ||
						s.streamUrl === state.currentStation.streamUrl
				);
				if (updated && state.status === 'idle') {
					state.currentStation = updated;
				}
			} else {
				const firstPlayable = list.find((s) => Boolean(s.streamUrl));
				if (firstPlayable) state.currentStation = firstPlayable;
			}

			await persistState();
			broadcastState();
			return { ok: true, count: list.length, source: base };
		}
	}

	return { ok: false, count: state.stations.length };
}

async function playStation(station) {
	await loadInitialState();
	const target = station || state.currentStation || state.stations.find((s) => Boolean(s.streamUrl));
	if (!target || !target.streamUrl) return;

	const isSame = state.currentStation && state.currentStation.id === target.id;
	if (isSame && (state.status === 'playing' || state.status === 'loading')) {
		await pausePlayback();
		return;
	}

	state.currentStation = target;
	state.status = 'loading';
	state.errorMessage = '';
	await persistState();
	broadcastState();

	await ensureOffscreenDocument();
	await chrome.runtime.sendMessage({
		target: 'offscreen',
		type: 'OFFSCREEN_PLAY',
		streamUrl: target.streamUrl,
		volume: state.volume,
		muted: state.muted
	});
}

async function pausePlayback() {
	await loadInitialState();
	state.status = 'paused';
	state.soundStarted = false;
	state.errorMessage = '';
	notifyAnalyticsStopped();
	broadcastState();

	if (await hasOffscreenDocument()) {
		await chrome.runtime
			.sendMessage({
				target: 'offscreen',
				type: 'OFFSCREEN_PAUSE'
			})
			.catch(() => {});
	}
}

async function stepStation(delta) {
	await loadInitialState();
	const playable = state.stations.filter((s) => Boolean(s.streamUrl));
	if (!playable.length) return;
	const idx = playable.findIndex((s) => s.id === state.currentStation?.id);
	const nextIdx =
		idx >= 0 ? (idx + delta + playable.length) % playable.length : 0;
	await playStation(playable[nextIdx]);
}

async function setVolume(volume, muted) {
	await loadInitialState();
	if (typeof volume === 'number') {
		state.volume = Math.max(0, Math.min(1, volume));
		if (state.volume > 0 && state.muted && typeof muted !== 'boolean') {
			state.muted = false;
		}
	}
	if (typeof muted === 'boolean') {
		state.muted = muted;
	}
	await persistState();
	broadcastState();

	if (await hasOffscreenDocument()) {
		await chrome.runtime
			.sendMessage({
				target: 'offscreen',
				type: 'OFFSCREEN_VOLUME',
				volume: state.volume,
				muted: state.muted
			})
			.catch(() => {});
	}
}

// ==================== Analytics Heartbeat ====================
function ensureAnalyticsSession() {
	const now = Date.now();
	if (!analyticsSession || now - analyticsSession.lastActiveMs > 30 * 60 * 1000) {
		analyticsSession = {
			id: generateId(),
			lastActiveMs: now,
			durationSec: 0,
			listenDurationSec: 0
		};
	} else {
		analyticsSession.lastActiveMs = now;
	}
}

function notifyAnalyticsPlaying(station) {
	if (!station) return;
	ensureAnalyticsSession();
	const key = station.id || station.streamUrl || station.name;
	if (activePlay && activePlay.stationKey === key) return;

	if (activePlay) {
		pendingFlushPlays.push({ ...activePlay });
	}
	activePlay = {
		playId: generateId(),
		stationKey: key,
		stationId: station.id && !String(station.id).startsWith('fallback-') && !String(station.id).startsWith('ssr-')
			? station.id
			: null,
		stationName: station.name,
		stationCity: station.city || null,
		durationSec: 0
	};
	flushAnalytics();
}

function notifyAnalyticsStopped() {
	if (activePlay) {
		pendingFlushPlays.push({ ...activePlay });
		activePlay = null;
		flushAnalytics();
	}
}

function flushAnalytics() {
	if (!analyticsSession || !visitorId) return;
	secondsSinceSync = 0;

	const plays = [...pendingFlushPlays];
	if (activePlay) plays.push({ ...activePlay });

	let timezone = '';
	try {
		timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
	} catch {
		// Ignore
	}

	const payload = {
		sessionId: analyticsSession.id,
		visitorId,
		durationSec: analyticsSession.durationSec,
		listenDurationSec: analyticsSession.listenDurationSec,
		timezone,
		referrer: 'chrome-extension://radiosunnah',
		entryPath: '/chrome-extension',
		isExtension: true,
		plays: plays.map((p) => ({
			playId: p.playId,
			stationId: p.stationId,
			stationName: p.stationName,
			stationCity: p.stationCity,
			durationSec: p.durationSec
		}))
	};

	const flushedIds = new Set(pendingFlushPlays.map((p) => p.playId));
	const endpoint = `${state.apiBaseUrl || PROD_BASE_URL}/api/analytics`;

	fetch(endpoint, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(payload)
	})
		.then((res) => {
			if (res.ok) {
				pendingFlushPlays = pendingFlushPlays.filter((p) => !flushedIds.has(p.playId));
			}
		})
		.catch(() => {});
}

// 1-second tick while audio is streaming in background
setInterval(() => {
	if (state.status !== 'playing' || !activePlay) return;
	ensureAnalyticsSession();
	analyticsSession.durationSec += 1;
	analyticsSession.listenDurationSec += 1;
	activePlay.durationSec += 1;
	secondsSinceSync += 1;

	if (secondsSinceSync >= 30) {
		flushAnalytics();
	}
}, 1000);

// ==================== Message & Command Listeners ====================
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
	if (!msg || msg.target === 'offscreen') return false;

	if (msg.type === 'OFFSCREEN_STATE') {
		state.status = msg.status;
		state.soundStarted = Boolean(msg.soundStarted);
		state.errorMessage = msg.errorMessage || '';

		if (state.status === 'playing' && state.currentStation) {
			notifyAnalyticsPlaying(state.currentStation);
		} else if (state.status === 'paused' || state.status === 'error') {
			notifyAnalyticsStopped();
		}

		broadcastState();
		return false;
	}

	if (msg.type === 'EXT_GET_STATE') {
		loadInitialState().then(() => {
			ensureAnalyticsSession();
			sendResponse({ state });
		});
		return true;
	}

	if (msg.type === 'EXT_SYNC_STATIONS') {
		syncStations().then((res) => sendResponse(res));
		return true;
	}

	if (msg.type === 'EXT_PLAY_STATION') {
		playStation(msg.station).then(() => sendResponse({ ok: true }));
		return true;
	}

	if (msg.type === 'EXT_TOGGLE_PLAY') {
		loadInitialState().then(async () => {
			if (state.status === 'playing' || state.status === 'loading') {
				await pausePlayback();
			} else {
				await playStation(state.currentStation);
			}
			sendResponse({ ok: true });
		});
		return true;
	}

	if (msg.type === 'EXT_PAUSE') {
		pausePlayback().then(() => sendResponse({ ok: true }));
		return true;
	}

	if (msg.type === 'EXT_NEXT') {
		stepStation(1).then(() => sendResponse({ ok: true }));
		return true;
	}

	if (msg.type === 'EXT_PREV') {
		stepStation(-1).then(() => sendResponse({ ok: true }));
		return true;
	}

	if (msg.type === 'EXT_SET_VOLUME') {
		setVolume(msg.volume, msg.muted).then(() => sendResponse({ ok: true }));
		return true;
	}

	return false;
});

chrome.commands.onCommand.addListener(async (command) => {
	await loadInitialState();
	if (command === 'toggle-play') {
		if (state.status === 'playing' || state.status === 'loading') {
			await pausePlayback();
		} else {
			await playStation(state.currentStation);
		}
	} else if (command === 'next-station') {
		await stepStation(1);
	}
});

chrome.runtime.onInstalled.addListener(() => {
	syncStations();
});

loadInitialState().then(() => {
	updateBadge();
});

// Persistent Offscreen Audio Engine for Chrome Manifest V3
let corsAudio = null;
let directAudio = null;
let activeAudio = null;

let audioCtx = null;
let analyser = null;
let freqData = null;
let usingWebAudio = false;

let currentVolume = 1;
let currentMuted = false;
let status = 'idle';
let soundStarted = false;
let intentionalStop = false;
let switchingStream = false;
let requestId = 0;

function emitState(nextStatus, errorMessage = '') {
	status = nextStatus;
	chrome.runtime
		.sendMessage({
			type: 'OFFSCREEN_STATE',
			status,
			soundStarted,
			errorMessage
		})
		.catch(() => {});
}

function attachListeners(el) {
	const markPlaying = () => {
		if (el !== activeAudio || intentionalStop) return;
		switchingStream = false;
		soundStarted = !el.paused;
		emitState('playing', '');
	};

	el.addEventListener('playing', () => {
		if (el !== activeAudio || intentionalStop) return;
		soundStarted = true;
		markPlaying();
	});

	el.addEventListener('canplay', () => {
		if (el !== activeAudio || intentionalStop) return;
		if (!el.paused) markPlaying();
	});

	el.addEventListener('timeupdate', () => {
		if (el !== activeAudio || intentionalStop) return;
		if (!el.paused && el.currentTime > 0) {
			if (!soundStarted || status !== 'playing') {
				soundStarted = true;
				markPlaying();
			}
		}
	});

	el.addEventListener('waiting', () => {
		if (el !== activeAudio || intentionalStop) return;
		if (status === 'playing') {
			soundStarted = false;
			emitState('loading', '');
		}
	});

	el.addEventListener('pause', () => {
		if (el !== activeAudio || switchingStream) return;
		if (intentionalStop && status !== 'idle') {
			soundStarted = false;
			emitState('paused', '');
		} else if (!intentionalStop && status === 'playing' && el.paused) {
			soundStarted = false;
			emitState('paused', '');
		}
	});

	el.addEventListener('error', () => {
		if (el !== activeAudio || intentionalStop || switchingStream || !el.getAttribute('src')) {
			return;
		}
		if (status === 'loading' || status === 'playing') {
			soundStarted = false;
			emitState('error', 'Stream sedang offline atau gangguan jaringan.');
		}
	});
}

function getCorsAudio() {
	if (!corsAudio) {
		const el = new Audio();
		el.crossOrigin = 'anonymous';
		el.preload = 'none';
		el.volume = currentMuted ? 0 : currentVolume;
		attachListeners(el);

		try {
			const Ctx = window.AudioContext || window.webkitAudioContext;
			if (Ctx) {
				audioCtx = new Ctx();
				analyser = audioCtx.createAnalyser();
				analyser.fftSize = 128;
				analyser.smoothingTimeConstant = 0.78;
				const source = audioCtx.createMediaElementSource(el);
				source.connect(analyser);
				analyser.connect(audioCtx.destination);
				freqData = new Uint8Array(analyser.frequencyBinCount);
			}
		} catch {
			analyser = null;
			freqData = null;
		}
		corsAudio = el;
	}
	return corsAudio;
}

function getDirectAudio() {
	if (!directAudio) {
		const el = new Audio();
		el.preload = 'none';
		el.volume = currentMuted ? 0 : currentVolume;
		attachListeners(el);
		directAudio = el;
	}
	return directAudio;
}

function stopElement(el) {
	if (!el) return;
	el.pause();
	el.removeAttribute('src');
	el.load();
}

async function playStream(streamUrl, volume, muted) {
	if (!streamUrl) return;

	if (typeof volume === 'number') currentVolume = Math.max(0, Math.min(1, volume));
	if (typeof muted === 'boolean') currentMuted = muted;

	const reqId = ++requestId;
	switchingStream = true;
	intentionalStop = false;
	soundStarted = false;
	emitState('loading', '');

	if (corsAudio && !corsAudio.paused) corsAudio.pause();
	if (directAudio && !directAudio.paused) directAudio.pause();

	// 1. Try CORS audio first for live Web Audio spectrum analyser
	const corsEl = getCorsAudio();
	activeAudio = corsEl;
	usingWebAudio = Boolean(analyser);

	if (audioCtx && audioCtx.state === 'suspended') {
		audioCtx.resume().catch(() => {});
	}

	corsEl.src = streamUrl;
	corsEl.volume = currentMuted ? 0 : currentVolume;
	corsEl.load();

	try {
		await corsEl.play();
		if (reqId !== requestId) return;
		switchingStream = false;
		soundStarted = true;
		emitState('playing', '');
		return;
	} catch (err) {
		if (reqId !== requestId) return;
		if (err && err.name === 'AbortError') {
			if (!corsEl.paused) {
				switchingStream = false;
				soundStarted = true;
				emitState('playing', '');
			}
			return;
		}
		stopElement(corsEl);
	}

	// 2. Fallback to direct HTMLAudioElement (for non-CORS Shoutcast/Icecast streams)
	const directEl = getDirectAudio();
	activeAudio = directEl;
	usingWebAudio = false;
	switchingStream = true;
	emitState('loading', '');

	directEl.src = streamUrl;
	directEl.volume = currentMuted ? 0 : currentVolume;
	directEl.load();

	try {
		await directEl.play();
		if (reqId !== requestId) return;
		switchingStream = false;
		soundStarted = true;
		emitState('playing', '');
	} catch (err) {
		if (reqId !== requestId) return;
		switchingStream = false;
		if (err && err.name === 'AbortError') {
			if (!directEl.paused) {
				soundStarted = true;
				emitState('playing', '');
			}
			return;
		}
		soundStarted = false;
		emitState('error', 'Siaran tidak dapat diputar saat ini.');
	}
}

function pauseStream() {
	++requestId;
	switchingStream = false;
	intentionalStop = true;
	soundStarted = false;
	stopElement(corsAudio);
	stopElement(directAudio);
	emitState('paused', '');
}

function applyVolume(volume, muted) {
	if (typeof volume === 'number') currentVolume = Math.max(0, Math.min(1, volume));
	if (typeof muted === 'boolean') currentMuted = muted;
	const effective = currentMuted ? 0 : currentVolume;
	if (corsAudio) corsAudio.volume = effective;
	if (directAudio) directAudio.volume = effective;
}

function sampleWaveBars(count = 26) {
	const out = new Array(count).fill(0);
	const hasSound = status === 'playing' && soundStarted && !currentMuted && currentVolume > 0;
	if (!hasSound) return out;

	let hasRealEnergy = false;
	if (usingWebAudio && analyser && freqData) {
		analyser.getByteFrequencyData(freqData);
		let sum = 0;
		const usableBins = Math.min(34, freqData.length - 1);
		for (let i = 1; i <= usableBins; i++) sum += freqData[i];

		if (sum > 0) {
			hasRealEnergy = true;
			const half = Math.floor(count / 2);
			for (let i = 0; i < count; i++) {
				const dist = Math.abs(i - (count - 1) / 2) / Math.max(1, half);
				const binIdx = 1 + Math.min(usableBins - 1, Math.floor(dist * (usableBins - 4)));
				const raw = freqData[binIdx] / 255;
				out[i] = +Math.min(1, Math.pow(raw, 0.85) * 1.15).toFixed(3);
			}
		}
	}

	if (!hasRealEnergy && activeAudio && !activeAudio.paused) {
		const t = performance.now() * 0.006;
		const volScale = Math.max(0.35, currentVolume);
		const cadence = 0.55 + 0.3 * Math.sin(t * 0.45) + 0.2 * Math.sin(t * 1.15 + 1.2);
		for (let i = 0; i < count; i++) {
			const centerWeight = 1 - (0.55 * Math.abs(i - (count - 1) / 2)) / Math.max(1, count / 2);
			const wave = 0.45 + 0.3 * Math.sin(t * 2.3 + i * 0.65) + 0.25 * Math.cos(t * 3.7 - i * 0.9);
			out[i] = +Math.max(0.08, Math.min(1, wave * cadence * centerWeight * volScale)).toFixed(3);
		}
	}
	return out;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
	if (!msg || msg.target !== 'offscreen') return false;

	if (msg.type === 'OFFSCREEN_PLAY') {
		playStream(msg.streamUrl, msg.volume, msg.muted);
		sendResponse({ ok: true });
		return false;
	}

	if (msg.type === 'OFFSCREEN_PAUSE') {
		pauseStream();
		sendResponse({ ok: true });
		return false;
	}

	if (msg.type === 'OFFSCREEN_VOLUME') {
		applyVolume(msg.volume, msg.muted);
		sendResponse({ ok: true });
		return false;
	}

	if (msg.type === 'OFFSCREEN_WAVE') {
		sendResponse({
			bars: sampleWaveBars(msg.count || 26),
			status,
			soundStarted
		});
		return false;
	}

	return false;
});

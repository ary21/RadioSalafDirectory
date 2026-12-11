// Popup & Side Panel UI Controller — Radio Sunnah Salafy Extension
const UI_PREFS_KEY = 'radiosalaf_ext_ui_prefs';

const BG_MAP = {
	makkah: 'backgrounds/makkah.jpg',
	madinah: 'backgrounds/madinah.jpg',
	'masjid-night': 'backgrounds/masjid-night.jpg'
};

let playerState = {
	stations: [],
	currentStation: null,
	status: 'idle',
	soundStarted: false,
	errorMessage: '',
	volume: 1,
	muted: false
};

let uiPrefs = {
	bgId: 'makkah',
	transparency: 0.45,
	dim: 0.18,
	skyAnimation: true
};

let searchQuery = '';
let selectedChip = 'Semua';

// Detect if opened inside Chrome Side Panel
if (new URLSearchParams(window.location.search).get('mode') === 'sidepanel') {
	document.body.classList.add('is-sidepanel');
	const btnSide = document.getElementById('btnSidePanel');
	if (btnSide) btnSide.classList.add('hidden');
}

// DOM References
const elBgImage = document.getElementById('bgImage');
const elBgDim = document.getElementById('bgDimOverlay');
const elSkyLayer = document.getElementById('skyLayer');
const elPlayerCard = document.getElementById('playerCard');
const elCountSub = document.getElementById('stationCountSubtitle');

const elStatusDot = document.getElementById('statusDot');
const elStatusText = document.getElementById('statusText');
const elStationName = document.getElementById('stationName');
const elStationMeta = document.getElementById('stationMeta');
const elStationTags = document.getElementById('stationTags');
const elStationWeb = document.getElementById('stationWebLink');
const elErrorBox = document.getElementById('errorBox');

const elEmblemGlow = document.getElementById('emblemGlow');
const elEmblemSpinner = document.getElementById('emblemSpinner');
const elIconPlay = document.getElementById('iconPlay');
const elIconPause = document.getElementById('iconPause');
const elIconLoading = document.getElementById('iconLoading');
const elVolRange = document.getElementById('volumeRange');
const elIconVolOn = document.getElementById('iconVolOn');
const elIconVolMute = document.getElementById('iconVolMute');

const elBtnInlineTrans = document.getElementById('btnInlineTrans');
const elInlineTransBox = document.getElementById('inlineTransBox');
const elTransPctBadge = document.getElementById('transPctBadge');
const elInlineTransLabel = document.getElementById('inlineTransLabel');
const elInlineTransRange = document.getElementById('inlineTransRange');

const elDrawer = document.getElementById('stationDrawer');
const elDrawerBackdrop = document.getElementById('stationDrawerBackdrop');
const elDrawerBtnLabel = document.getElementById('drawerBtnLabel');
const elSearchInput = document.getElementById('searchInput');
const elChipContainer = document.getElementById('chipContainer');
const elStationList = document.getElementById('stationList');
const elSyncIcon = document.getElementById('syncIcon');

const elThemeSheet = document.getElementById('themeSheet');
const elThemeBackdrop = document.getElementById('themeBackdrop');
const elModalTransLabel = document.getElementById('modalTransLabel');
const elModalTransRange = document.getElementById('modalTransRange');
const elModalDimLabel = document.getElementById('modalDimLabel');
const elModalDimRange = document.getElementById('modalDimRange');
const elSkyAnimCheck = document.getElementById('skyAnimCheckbox');

function applyUiPrefs() {
	const bgSrc = BG_MAP[uiPrefs.bgId] || BG_MAP.makkah;
	if (elBgImage.getAttribute('src') !== bgSrc) {
		elBgImage.setAttribute('src', bgSrc);
	}

	const t = Math.max(0, Math.min(0.95, uiPrefs.transparency));
	const alpha = Math.max(0.04, +(0.92 * (1 - t)).toFixed(3));
	const blurPx = Math.max(1, Math.round(22 * (1 - t * 0.9)));
	const borderAlpha = +(0.12 + (1 - t) * 0.14).toFixed(3);

	elPlayerCard.style.backgroundColor = `rgba(8, 22, 17, ${alpha})`;
	elPlayerCard.style.backdropFilter = `blur(${blurPx}px)`;
	elPlayerCard.style.webkitBackdropFilter = `blur(${blurPx}px)`;
	elPlayerCard.style.borderColor = `rgba(255, 255, 255, ${borderAlpha})`;

	const pctStr = `${Math.round(t * 100)}%`;
	elTransPctBadge.textContent = pctStr;
	elInlineTransLabel.textContent = pctStr;
	elModalTransLabel.textContent = pctStr;
	elInlineTransRange.value = String(t);
	elModalTransRange.value = String(t);

	const d = Math.max(0.05, Math.min(0.8, uiPrefs.dim));
	elBgDim.style.background = `linear-gradient(180deg, rgba(6,16,14,${Math.min(0.85, d + 0.14)}) 0%, rgba(7,18,15,${Math.max(0.02, d * 0.65)}) 36%, rgba(7,18,15,${d}) 70%, rgba(6,14,11,${Math.min(0.92, d + 0.24)}) 100%)`;
	elModalDimLabel.textContent = `${Math.round(d * 100)}%`;
	elModalDimRange.value = String(d);

	elSkyLayer.classList.toggle('hidden', !uiPrefs.skyAnimation);
	elSkyAnimCheck.checked = Boolean(uiPrefs.skyAnimation);

	document.querySelectorAll('.preset-card').forEach((btn) => {
		btn.classList.toggle('active', btn.getAttribute('data-bg') === uiPrefs.bgId);
	});
}

function saveUiPrefs() {
	chrome.storage.local.set({ [UI_PREFS_KEY]: uiPrefs }).catch(() => {});
}

function getInitials(name) {
	const words = String(name || 'RS')
		.replace(/^radio\s+/i, '')
		.trim()
		.split(/\s+/);
	if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
	return (words[0]?.slice(0, 2) || 'RS').toUpperCase();
}

function renderPlayer() {
	const st = playerState.currentStation;
	const count = playerState.stations.length;
	elCountSub.textContent = `${count} Stasiun Dakwah`;
	elDrawerBtnLabel.textContent = `Daftar Stasiun (${count} Radio)`;

	elStatusDot.className = 'status-dot';
	if (playerState.status === 'playing') {
		elStatusDot.classList.add('playing');
		elStatusText.textContent = 'Sedang Diputar • Live';
	} else if (playerState.status === 'loading') {
		elStatusDot.classList.add('loading');
		elStatusText.textContent = 'Menghubungkan...';
	} else if (playerState.status === 'paused') {
		elStatusText.textContent = 'Siaran Dihentikan';
	} else if (playerState.status === 'error') {
		elStatusDot.classList.add('error');
		elStatusText.textContent = 'Gangguan Stream';
	} else {
		elStatusText.textContent = 'Siap Diputar';
	}

	elStationName.textContent = st ? st.name : 'Pilih Stasiun Radio';
	elStationMeta.textContent = st
		? [st.city, st.frequencyLabel].filter(Boolean).join(' • ') || 'Streaming Dakwah Sunnah'
		: 'Klik tombol putar untuk mendengarkan';

	elStationTags.innerHTML = '';
	if (st && st.tags) {
		st.tags
			.split(',')
			.slice(0, 3)
			.forEach((raw) => {
				const clean = raw.trim();
				if (!clean) return;
				const span = document.createElement('span');
				span.className = 'tag-pill';
				span.textContent = `#${clean}`;
				elStationTags.appendChild(span);
			});
	}

	if (st && st.websiteUrl) {
		elStationWeb.href = st.websiteUrl;
		elStationWeb.classList.remove('hidden');
	} else {
		elStationWeb.classList.add('hidden');
	}

	if (playerState.errorMessage) {
		elErrorBox.textContent = playerState.errorMessage;
		elErrorBox.classList.remove('hidden');
	} else {
		elErrorBox.classList.add('hidden');
	}

	const isPlaying = playerState.status === 'playing';
	const isLoading = playerState.status === 'loading';
	elEmblemGlow.classList.toggle('hidden', !isPlaying);
	elEmblemSpinner.classList.toggle('hidden', !isLoading);

	elIconLoading.classList.toggle('hidden', !isLoading);
	elIconPause.classList.toggle('hidden', isLoading || !isPlaying);
	elIconPlay.classList.toggle('hidden', isLoading || isPlaying);

	const effectiveVol = playerState.muted ? 0 : playerState.volume;
	elVolRange.value = String(effectiveVol);
	const isSilent = playerState.muted || playerState.volume === 0;
	elIconVolOn.classList.toggle('hidden', isSilent);
	elIconVolMute.classList.toggle('hidden', !isSilent);
}

function buildChips() {
	const chips = new Set(['Semua']);
	for (const s of playerState.stations) {
		if (s.tags) {
			for (const raw of s.tags.split(',')) {
				const c = raw.trim();
				if (c && chips.size < 8) chips.add(c.charAt(0).toUpperCase() + c.slice(1));
			}
		}
	}
	for (const s of playerState.stations) {
		if (s.city && chips.size < 11) chips.add(s.city.trim());
	}

	elChipContainer.innerHTML = '';
	chips.forEach((chip) => {
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = `chip-btn${selectedChip === chip ? ' active' : ''}`;
		btn.textContent = chip;
		btn.addEventListener('click', () => {
			selectedChip = chip;
			buildChips();
			renderStationList();
		});
		elChipContainer.appendChild(btn);
	});
}

function renderStationList() {
	const q = searchQuery.trim().toLowerCase();
	const chip = selectedChip === 'Semua' ? '' : selectedChip.toLowerCase();

	const filtered = playerState.stations.filter((s) => {
		const hay = [s.name, s.city, s.frequencyLabel, s.tags].filter(Boolean).join(' ').toLowerCase();
		return (!q || hay.includes(q)) && (!chip || hay.includes(chip));
	});

	elStationList.innerHTML = '';

	if (!filtered.length) {
		const empty = document.createElement('div');
		empty.style.textAlign = 'center';
		empty.style.padding = '28px 12px';
		empty.style.fontSize = '12px';
		empty.style.color = 'rgba(255,255,255,0.55)';
		empty.textContent = 'Tidak ada stasiun yang cocok dengan pencarian.';
		elStationList.appendChild(empty);
		return;
	}

	filtered.forEach((s) => {
		const isCurrent = playerState.currentStation && playerState.currentStation.id === s.id;
		const isActive = isCurrent && (playerState.status === 'playing' || playerState.status === 'loading');

		const row = document.createElement('div');
		row.className = `station-item${isActive ? ' active' : ''}`;

		const avatar = document.createElement('div');
		avatar.className = 'st-avatar';
		avatar.textContent = getInitials(s.name);

		const info = document.createElement('div');
		info.className = 'st-info';

		const nameEl = document.createElement('div');
		nameEl.className = 'st-name';
		nameEl.textContent = s.name;

		const subEl = document.createElement('div');
		subEl.className = 'st-sub';
		subEl.textContent = [s.city, s.frequencyLabel].filter(Boolean).join(' • ') || 'Streaming Online';

		info.appendChild(nameEl);
		info.appendChild(subEl);

		row.appendChild(avatar);
		row.appendChild(info);

		if (isActive) {
			const pill = document.createElement('span');
			pill.className = 'st-live-pill';
			pill.textContent = playerState.status === 'loading' ? 'Load' : 'Live';
			row.appendChild(pill);
		}

		row.addEventListener('click', () => {
			if (!s.streamUrl) return;
			const willPlay = !isCurrent || playerState.status !== 'playing';
			chrome.runtime.sendMessage({ type: 'EXT_PLAY_STATION', station: s });
			if (willPlay) closeDrawer();
		});

		elStationList.appendChild(row);
	});
}

function openDrawer() {
	elDrawer.classList.add('open');
	elDrawerBackdrop.classList.remove('hidden');
}

function closeDrawer() {
	elDrawer.classList.remove('open');
	elDrawerBackdrop.classList.add('hidden');
}

function openTheme() {
	elThemeSheet.classList.add('open');
	elThemeBackdrop.classList.remove('hidden');
}

function closeTheme() {
	elThemeSheet.classList.remove('open');
	elThemeBackdrop.classList.add('hidden');
}

// ==================== Event Bindings ====================
document.getElementById('btnPlayPause').addEventListener('click', () => {
	chrome.runtime.sendMessage({ type: 'EXT_TOGGLE_PLAY' });
});

document.getElementById('btnPrev').addEventListener('click', () => {
	chrome.runtime.sendMessage({ type: 'EXT_PREV' });
});

document.getElementById('btnNext').addEventListener('click', () => {
	chrome.runtime.sendMessage({ type: 'EXT_NEXT' });
});

document.getElementById('btnMute').addEventListener('click', () => {
	chrome.runtime.sendMessage({
		type: 'EXT_SET_VOLUME',
		muted: !playerState.muted
	});
});

elVolRange.addEventListener('input', (e) => {
	const val = parseFloat(e.target.value);
	chrome.runtime.sendMessage({
		type: 'EXT_SET_VOLUME',
		volume: val,
		muted: val === 0
	});
});

elBtnInlineTrans.addEventListener('click', () => {
	const hidden = elInlineTransBox.classList.toggle('hidden');
	elBtnInlineTrans.classList.toggle('active', !hidden);
});

function handleTransInput(val) {
	uiPrefs.transparency = parseFloat(val);
	applyUiPrefs();
	saveUiPrefs();
}

elInlineTransRange.addEventListener('input', (e) => handleTransInput(e.target.value));
elModalTransRange.addEventListener('input', (e) => handleTransInput(e.target.value));

elModalDimRange.addEventListener('input', (e) => {
	uiPrefs.dim = parseFloat(e.target.value);
	applyUiPrefs();
	saveUiPrefs();
});

elSkyAnimCheck.addEventListener('change', (e) => {
	uiPrefs.skyAnimation = e.target.checked;
	applyUiPrefs();
	saveUiPrefs();
});

document.querySelectorAll('.preset-card').forEach((btn) => {
	btn.addEventListener('click', () => {
		uiPrefs.bgId = btn.getAttribute('data-bg') || 'makkah';
		applyUiPrefs();
		saveUiPrefs();
	});
});

document.getElementById('btnOpenDrawer').addEventListener('click', openDrawer);
document.getElementById('btnCloseDrawer').addEventListener('click', closeDrawer);
elDrawerBackdrop.addEventListener('click', closeDrawer);

document.getElementById('btnThemeModal').addEventListener('click', openTheme);
document.getElementById('btnCloseTheme').addEventListener('click', closeTheme);
elThemeBackdrop.addEventListener('click', closeTheme);

// Two-finger trackpad scroll / mouse wheel up on main stage opens station drawer smoothly
document.getElementById('mainStage').addEventListener('wheel', (e) => {
	if (e.deltaY > 28 && !elDrawer.classList.contains('open')) {
		openDrawer();
	}
});

elSearchInput.addEventListener('input', (e) => {
	searchQuery = e.target.value || '';
	renderStationList();
});

document.getElementById('btnSyncStations').addEventListener('click', () => {
	elSyncIcon.classList.add('spinning');
	chrome.runtime.sendMessage({ type: 'EXT_SYNC_STATIONS' }, () => {
		setTimeout(() => elSyncIcon.classList.remove('spinning'), 400);
	});
});

document.getElementById('btnSidePanel').addEventListener('click', async () => {
	try {
		if (chrome.sidePanel && chrome.sidePanel.open) {
			const win = await chrome.windows.getCurrent();
			await chrome.sidePanel.open({ windowId: win.id });
			window.close();
		}
	} catch {
		// Ignore if browser doesn't support programmatic sidePanel.open
	}
});

// Listen for background state updates
chrome.runtime.onMessage.addListener((msg) => {
	if (msg && msg.type === 'PLAYER_STATE_UPDATED' && msg.state) {
		playerState = msg.state;
		renderPlayer();
		buildChips();
		renderStationList();
	}
});

// ==================== Live Wave Equalizer & Sky Birds Canvas ====================
const waveCanvas = document.getElementById('waveCanvas');
const waveCtx = waveCanvas.getContext('2d');
let currentBars = new Array(24).fill(0);
let targetBars = new Array(24).fill(0);

setInterval(() => {
	if (playerState.status === 'playing' && !playerState.muted && playerState.volume > 0) {
		chrome.runtime.sendMessage({ target: 'offscreen', type: 'OFFSCREEN_WAVE', count: 24 }, (res) => {
			if (chrome.runtime.lastError) return;
			if (res && Array.isArray(res.bars)) {
				targetBars = res.bars;
			}
		});
	} else {
		targetBars = new Array(24).fill(0);
	}
}, 90);

const birdCanvas = document.getElementById('birdCanvas');
const birdCtx = birdCanvas.getContext('2d');
const birds = [
	{ x: 40, yR: 0.24, spd: 18, sc: 0.85, ph: 0.2, off: 0.0, op: 0.58 },
	{ x: 22, yR: 0.27, spd: 18.3, sc: 0.74, ph: 1.4, off: 0.6, op: 0.5 },
	{ x: 8, yR: 0.22, spd: 17.8, sc: 0.68, ph: 2.6, off: 1.2, op: 0.45 },
	{ x: 210, yR: 0.15, spd: 13.5, sc: 0.55, ph: 1.0, off: 2.1, op: 0.4 },
	{ x: 195, yR: 0.17, spd: 13.7, sc: 0.5, ph: 2.4, off: 2.7, op: 0.36 }
];

function resizeBirdCanvas() {
	const rect = birdCanvas.getBoundingClientRect();
	birdCanvas.width = Math.max(320, rect.width || 380);
	birdCanvas.height = Math.max(150, rect.height || 260);
}
resizeBirdCanvas();
window.addEventListener('resize', resizeBirdCanvas);

let lastAnim = performance.now();
function animate(now) {
	const dt = Math.min(0.05, (now - lastAnim) / 1000);
	lastAnim = now;

	// 1. Draw Equalizer
	waveCtx.clearRect(0, 0, waveCanvas.width, waveCanvas.height);
	const barCount = currentBars.length;
	const gap = 3;
	const barW = (waveCanvas.width - gap * (barCount - 1)) / barCount;

	for (let i = 0; i < barCount; i++) {
		currentBars[i] += (targetBars[i] - currentBars[i]) * 0.28;
		const v = currentBars[i];
		const h = Math.max(2, v * (waveCanvas.height - 4));
		const x = i * (barW + gap);
		const y = (waveCanvas.height - h) / 2;
		waveCtx.fillStyle = v > 0.03 ? `rgba(110, 231, 183, ${0.45 + v * 0.55})` : 'rgba(255,255,255,0.14)';
		waveCtx.beginPath();
		waveCtx.roundRect(x, y, barW, h, 99);
		waveCtx.fill();
	}

	// 2. Draw Flying Sky Birds
	if (uiPrefs.skyAnimation) {
		const bw = birdCanvas.width;
		const bh = birdCanvas.height;
		birdCtx.clearRect(0, 0, bw, bh);
		const tSec = now * 0.001;

		for (const b of birds) {
			b.x += b.spd * dt;
			if (b.x > bw + 24) b.x = -24;

			const cycle = (tSec + b.off) % 4.4;
			const flap = cycle > 2.0 && cycle < 3.9 ? 0.12 : 1;
			b.ph += dt * 7.2 * (0.35 + 0.65 * flap);
			const lift = Math.sin(b.ph) * flap + (1 - flap) * 0.2;
			const y = b.yR * bh + Math.sin(tSec * 0.6 + b.off) * 5 - lift * 1.4;
			const span = 7.5 * b.sc;

			birdCtx.save();
			birdCtx.translate(b.x, y);
			birdCtx.strokeStyle = `rgba(24, 42, 56, ${b.op})`;
			birdCtx.lineWidth = Math.max(1, 1.35 * b.sc);
			birdCtx.lineCap = 'round';
			birdCtx.beginPath();
			birdCtx.moveTo(-span, -lift * span * 0.7);
			birdCtx.quadraticCurveTo(-span * 0.48, -span * 0.34 - lift * span * 0.4, 0, 0);
			birdCtx.quadraticCurveTo(span * 0.48, -span * 0.34 - lift * span * 0.4, span, -lift * span * 0.7);
			birdCtx.stroke();
			birdCtx.restore();
		}
	}

	requestAnimationFrame(animate);
}

// ==================== Bootstrap ====================
(async function init() {
	try {
		const stored = await chrome.storage.local.get([UI_PREFS_KEY]);
		if (stored[UI_PREFS_KEY]) {
			uiPrefs = { ...uiPrefs, ...stored[UI_PREFS_KEY] };
		}
	} catch {
		// Ignore
	}
	applyUiPrefs();

	chrome.runtime.sendMessage({ type: 'EXT_GET_STATE' }, (res) => {
		if (res && res.state) {
			playerState = res.state;
			renderPlayer();
			buildChips();
			renderStationList();
		}
		// Trigger background station sync silently so station list is always fresh
		chrome.runtime.sendMessage({ type: 'EXT_SYNC_STATIONS' });
	});

	requestAnimationFrame(animate);
})();

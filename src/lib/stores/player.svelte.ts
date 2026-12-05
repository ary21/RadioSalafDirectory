import { untrack } from 'svelte';
import { analytics } from '$lib/stores/analytics.svelte';

export interface StationItem {
	id: string;
	name: string;
	city?: string | null;
	frequencyLabel?: string | null;
	websiteUrl?: string | null;
	streamUrl?: string | null;
	tags?: string | null;
}

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

const LAST_STATION_KEY = 'radiosalaf:lastStation';
const VOLUME_KEY = 'radiosalaf:volume';

class RadioPlayerStore {
	stations = $state.raw<StationItem[]>([]);
	currentStation = $state.raw<StationItem | null>(null);
	status = $state<PlayerStatus>('idle');
	soundStarted = $state<boolean>(false);
	volume = $state<number>(1);
	muted = $state<boolean>(false);
	expanded = $state<boolean>(false);
	errorMessage = $state<string>('');

	private corsAudio: HTMLAudioElement | null = null;
	private directAudio: HTMLAudioElement | null = null;
	private activeAudio: HTMLAudioElement | null = null;

	private audioCtx: AudioContext | null = null;
	private analyser: AnalyserNode | null = null;
	private freqData: Uint8Array<ArrayBuffer> | null = null;
	private usingWebAudio = false;

	private initialized = false;
	private requestId = 0;
	private intentionalStop = false;
	private switchingStream = false;

	init() {
		if (this.initialized || typeof window === 'undefined') return;
		this.initialized = true;

		try {
			const savedVol = localStorage.getItem(VOLUME_KEY);
			if (savedVol !== null) {
				const parsed = parseFloat(savedVol);
				if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) {
					this.volume = parsed;
				}
			}
			const savedStation = localStorage.getItem(LAST_STATION_KEY);
			if (savedStation && !this.currentStation) {
				const parsed = JSON.parse(savedStation) as StationItem;
				if (parsed?.id && parsed?.streamUrl) {
					this.currentStation = parsed;
				}
			}
		} catch {
			// Ignore storage errors
		}

		this.setupMediaSessionHandlers();
	}

	private isIosWebKit(): boolean {
		if (typeof navigator === 'undefined') return false;
		return /iPad|iPhone|iPod/.test(navigator.userAgent);
	}

	private attachAudioListeners(el: HTMLAudioElement) {
		const markPlaying = () => {
			if (el !== this.activeAudio || this.intentionalStop) return;
			this.switchingStream = false;
			this.status = 'playing';
			this.errorMessage = '';
			this.syncMediaSessionPlaybackState('playing');
			if (this.currentStation) {
				analytics.notifyStationPlaying(this.currentStation);
			}
		};

		el.addEventListener('playing', () => {
			markPlaying();
			if (el === this.activeAudio && !el.paused) {
				this.soundStarted = true;
			}
		});

		el.addEventListener('play', () => {
			if (el !== this.activeAudio || this.intentionalStop) return;
			if (this.status !== 'playing') {
				this.status = 'loading';
			}
		});

		el.addEventListener('canplay', () => {
			if (el !== this.activeAudio || this.intentionalStop) return;
			if (!el.paused) {
				markPlaying();
			}
		});

		el.addEventListener('timeupdate', () => {
			if (el !== this.activeAudio || this.intentionalStop) return;
			if (!el.paused && el.currentTime > 0) {
				if (!this.soundStarted) {
					this.soundStarted = true;
				}
				if (this.status !== 'playing') {
					markPlaying();
				}
			}
		});

		el.addEventListener('waiting', () => {
			if (el !== this.activeAudio || this.intentionalStop) return;
			if (this.status === 'playing') {
				this.status = 'loading';
				this.soundStarted = false;
				analytics.notifyPlaybackPausedOrStopped(false);
			}
		});

		el.addEventListener('pause', () => {
			if (el !== this.activeAudio || this.switchingStream) return;

			if (this.intentionalStop && this.status !== 'idle') {
				this.status = 'paused';
				this.soundStarted = false;
				this.syncMediaSessionPlaybackState('paused');
				analytics.notifyPlaybackPausedOrStopped(true);
			} else if (!this.intentionalStop && this.status === 'playing' && el.paused) {
				this.status = 'paused';
				this.soundStarted = false;
				this.syncMediaSessionPlaybackState('paused');
				analytics.notifyPlaybackPausedOrStopped(true);
			}
		});

		el.addEventListener('error', () => {
			if (
				el !== this.activeAudio ||
				this.intentionalStop ||
				this.switchingStream ||
				!el.getAttribute('src')
			) {
				return;
			}
			if (this.status === 'loading' || this.status === 'playing') {
				this.status = 'error';
				this.soundStarted = false;
				this.errorMessage = 'Stream sedang offline atau gangguan jaringan.';
				this.syncMediaSessionPlaybackState('none');
				analytics.notifyPlaybackPausedOrStopped(true);
			}
		});
	}

	private getCorsAudio(): HTMLAudioElement | null {
		if (typeof window === 'undefined') return null;
		if (!this.corsAudio) {
			const el = new Audio();
			el.crossOrigin = 'anonymous';
			el.preload = 'none';
			el.volume = this.muted ? 0 : this.volume;
			this.attachAudioListeners(el);

			try {
				const Ctx = window.AudioContext || (window as any).webkitAudioContext;
				if (Ctx) {
					this.audioCtx = new Ctx();
					this.analyser = this.audioCtx.createAnalyser();
					this.analyser.fftSize = 128;
					this.analyser.smoothingTimeConstant = 0.78;
					const source = this.audioCtx.createMediaElementSource(el);
					source.connect(this.analyser);
					this.analyser.connect(this.audioCtx.destination);
					this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
				}
			} catch {
				this.analyser = null;
				this.freqData = null;
			}

			this.corsAudio = el;
		}
		return this.corsAudio;
	}

	private getDirectAudio(): HTMLAudioElement | null {
		if (typeof window === 'undefined') return null;
		if (!this.directAudio) {
			const el = new Audio();
			el.preload = 'none';
			el.volume = this.muted ? 0 : this.volume;
			this.attachAudioListeners(el);
			this.directAudio = el;
		}
		return this.directAudio;
	}

	private stopElement(el: HTMLAudioElement | null) {
		if (!el) return;
		el.pause();
		el.removeAttribute('src');
		el.load();
	}

	setStations(list: StationItem[]) {
		// Use untrack so calling setStations inside a component $effect NEVER subscribes
		// that $effect to currentStation / status mutations (prevents effect_update_depth_exceeded!)
		untrack(() => {
			const playable = list.filter((s) => Boolean(s.streamUrl));
			if (playable.length === 0) return;

			this.stations = playable;
			if (this.currentStation) {
				const updated = playable.find((s) => s.id === this.currentStation?.id);
				if (updated && this.status === 'idle' && this.currentStation !== updated) {
					this.currentStation = updated;
				}
			} else {
				this.currentStation = playable[0];
			}
		});
	}

	get isPlaying() {
		return this.status === 'playing';
	}

	get isLoading() {
		return this.status === 'loading';
	}

	get hasSound() {
		return this.status === 'playing' && this.soundStarted && !this.muted && this.volume > 0;
	}

	isStationActive(id: string) {
		return this.currentStation?.id === id && (this.status === 'playing' || this.status === 'loading');
	}

	sampleWaveBars(out: Float32Array, timeMs: number) {
		const count = out.length;
		if (!this.hasSound) {
			out.fill(0);
			return;
		}

		let hasRealEnergy = false;

		if (this.usingWebAudio && this.analyser && this.freqData) {
			this.analyser.getByteFrequencyData(this.freqData);
			let sum = 0;
			const usableBins = Math.min(34, this.freqData.length - 1);
			for (let i = 1; i <= usableBins; i++) {
				sum += this.freqData[i];
			}

			if (sum > 0) {
				hasRealEnergy = true;
				const half = Math.floor(count / 2);
				for (let i = 0; i < count; i++) {
					const distFromCenter = Math.abs(i - (count - 1) / 2) / Math.max(1, half);
					const binIdx = 1 + Math.min(usableBins - 1, Math.floor(distFromCenter * (usableBins - 4)));
					const raw = this.freqData[binIdx] / 255;
					out[i] = Math.min(1, Math.pow(raw, 0.85) * 1.15);
				}
			}
		}

		if (!hasRealEnergy && this.activeAudio && !this.activeAudio.paused) {
			if (!this.usingWebAudio) {
				const t = timeMs * 0.006;
				const volScale = Math.max(0.35, this.volume);
				const cadence = 0.55 + 0.3 * Math.sin(t * 0.45) + 0.2 * Math.sin(t * 1.15 + 1.2);
				for (let i = 0; i < count; i++) {
					const centerWeight = 1 - (0.55 * Math.abs(i - (count - 1) / 2)) / Math.max(1, count / 2);
					const wave = 0.45 + 0.3 * Math.sin(t * 2.3 + i * 0.65) + 0.25 * Math.cos(t * 3.7 - i * 0.9);
					out[i] = Math.max(0.08, Math.min(1, wave * cadence * centerWeight * volScale));
				}
			} else {
				for (let i = 0; i < count; i++) {
					out[i] = 0.06;
				}
			}
		}
	}

	async playStation(station: StationItem) {
		if (!station.streamUrl) return;

		const isSame = this.currentStation?.id === station.id;

		if (isSame && (this.status === 'playing' || this.status === 'loading')) {
			this.pause();
			return;
		}

		const reqId = ++this.requestId;
		this.switchingStream = true;
		this.intentionalStop = false;
		this.soundStarted = false;
		this.errorMessage = '';
		this.currentStation = station;
		this.status = 'loading';

		try {
			localStorage.setItem(LAST_STATION_KEY, JSON.stringify(station));
		} catch {
			// Ignore storage errors
		}

		if (this.corsAudio && !this.corsAudio.paused) this.corsAudio.pause();
		if (this.directAudio && !this.directAudio.paused) this.directAudio.pause();

		this.updateMediaSessionMetadata(station);

		if (!this.isIosWebKit()) {
			const corsEl = this.getCorsAudio();
			if (corsEl) {
				this.activeAudio = corsEl;
				this.usingWebAudio = Boolean(this.analyser);

				if (this.audioCtx && this.audioCtx.state === 'suspended') {
					this.audioCtx.resume().catch(() => {});
				}

				corsEl.src = station.streamUrl;
				corsEl.volume = this.muted ? 0 : this.volume;
				corsEl.load();

				try {
					await corsEl.play();
					if (reqId !== this.requestId) return;
					this.switchingStream = false;
					this.status = 'playing';
					this.soundStarted = true;
					this.errorMessage = '';
					this.syncMediaSessionPlaybackState('playing');
					analytics.notifyStationPlaying(station);
					return;
				} catch (err: any) {
					if (reqId !== this.requestId) return;
					if (err?.name === 'AbortError') {
						if (!corsEl.paused) {
							this.switchingStream = false;
							this.status = 'playing';
							this.soundStarted = true;
							analytics.notifyStationPlaying(station);
						}
						return;
					}
					this.stopElement(corsEl);
				}
			}
		}

		const directEl = this.getDirectAudio();
		if (!directEl) return;

		this.activeAudio = directEl;
		this.usingWebAudio = false;
		this.switchingStream = true;
		this.status = 'loading';

		directEl.src = station.streamUrl;
		directEl.volume = this.muted ? 0 : this.volume;
		directEl.load();

		try {
			await directEl.play();
			if (reqId !== this.requestId) return;
			this.switchingStream = false;
			this.status = 'playing';
			this.soundStarted = true;
			this.errorMessage = '';
			this.syncMediaSessionPlaybackState('playing');
			analytics.notifyStationPlaying(station);
		} catch (err: any) {
			if (reqId !== this.requestId) return;
			this.switchingStream = false;

			if (err?.name === 'AbortError') {
				if (!directEl.paused) {
					this.status = 'playing';
					this.soundStarted = true;
					analytics.notifyStationPlaying(station);
				}
				return;
			}

			this.status = 'error';
			this.soundStarted = false;
			this.errorMessage = 'Siaran tidak dapat diputar saat ini.';
			this.syncMediaSessionPlaybackState('none');
			analytics.notifyPlaybackPausedOrStopped(true);
		}
	}

	async togglePlay(station?: StationItem) {
		if (station) {
			await this.playStation(station);
			return;
		}
		if (!this.currentStation) {
			if (this.stations.length > 0) {
				await this.playStation(this.stations[0]);
			}
			return;
		}
		if (this.status === 'playing' || this.status === 'loading') {
			this.pause();
		} else {
			await this.playStation(this.currentStation);
		}
	}

	pause() {
		++this.requestId;
		this.switchingStream = false;
		this.intentionalStop = true;
		this.soundStarted = false;
		this.errorMessage = '';

		this.stopElement(this.corsAudio);
		this.stopElement(this.directAudio);

		this.status = 'paused';
		this.syncMediaSessionPlaybackState('paused');
		analytics.notifyPlaybackPausedOrStopped(true);
	}

	async nextStation() {
		if (!this.stations.length) return;
		const idx = this.stations.findIndex((s) => s.id === this.currentStation?.id);
		const nextIdx = idx >= 0 ? (idx + 1) % this.stations.length : 0;
		await this.playStation(this.stations[nextIdx]);
	}

	async prevStation() {
		if (!this.stations.length) return;
		const idx = this.stations.findIndex((s) => s.id === this.currentStation?.id);
		const prevIdx = idx > 0 ? idx - 1 : this.stations.length - 1;
		await this.playStation(this.stations[prevIdx]);
	}

	setVolume(val: number) {
		const clamped = Math.max(0, Math.min(1, val));
		this.volume = clamped;
		if (clamped > 0 && this.muted) {
			this.muted = false;
		}
		const effective = this.muted ? 0 : clamped;
		if (this.corsAudio) this.corsAudio.volume = effective;
		if (this.directAudio) this.directAudio.volume = effective;
		try {
			localStorage.setItem(VOLUME_KEY, String(clamped));
		} catch {
			// Ignore
		}
	}

	toggleMute() {
		this.muted = !this.muted;
		const effective = this.muted ? 0 : this.volume;
		if (this.corsAudio) this.corsAudio.volume = effective;
		if (this.directAudio) this.directAudio.volume = effective;
	}

	private syncMediaSessionPlaybackState(state: MediaSessionPlaybackState) {
		if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
		try {
			navigator.mediaSession.playbackState = state;
		} catch {
			// Ignore
		}
	}

	private updateMediaSessionMetadata(station: StationItem) {
		if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
		try {
			navigator.mediaSession.metadata = new MediaMetadata({
				title: station.name,
				artist:
					[station.city, station.frequencyLabel].filter(Boolean).join(' • ') ||
					'Radio Dakwah Sunnah',
				album: 'Radio Salaf Directory',
				artwork: [
					{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
					{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }
				]
			});
		} catch {
			// Ignore unsupported MediaMetadata environments
		}
	}

	private setupMediaSessionHandlers() {
		if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
		try {
			navigator.mediaSession.setActionHandler('play', () => this.togglePlay());
			navigator.mediaSession.setActionHandler('pause', () => this.pause());
			navigator.mediaSession.setActionHandler('stop', () => this.pause());
			navigator.mediaSession.setActionHandler('previoustrack', () => this.prevStation());
			navigator.mediaSession.setActionHandler('nexttrack', () => this.nextStation());
		} catch {
			// Ignore unsupported handlers
		}
	}
}

export const player = new RadioPlayerStore();

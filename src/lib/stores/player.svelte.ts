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
	stations = $state<StationItem[]>([]);
	currentStation = $state<StationItem | null>(null);
	status = $state<PlayerStatus>('idle');
	volume = $state<number>(1);
	muted = $state<boolean>(false);
	expanded = $state<boolean>(false);
	errorMessage = $state<string>('');

	private audio: HTMLAudioElement | null = null;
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

		this.ensureAudio();
		this.setupMediaSessionHandlers();
	}

	private ensureAudio(): HTMLAudioElement | null {
		if (typeof window === 'undefined') return null;
		if (this.audio) return this.audio;

		const el = new Audio();
		el.preload = 'none';
		el.volume = this.muted ? 0 : this.volume;

		const markPlaying = () => {
			if (this.intentionalStop) return;
			this.switchingStream = false;
			this.status = 'playing';
			this.errorMessage = '';
			this.syncMediaSessionPlaybackState('playing');
		};

		el.addEventListener('playing', markPlaying);

		el.addEventListener('play', () => {
			if (!this.intentionalStop && this.status !== 'playing') {
				this.status = 'loading';
			}
		});

		el.addEventListener('canplay', () => {
			if (!this.intentionalStop && !el.paused) {
				markPlaying();
			}
		});

		el.addEventListener('timeupdate', () => {
			if (!this.intentionalStop && !el.paused && el.currentTime > 0 && this.status !== 'playing') {
				markPlaying();
			}
		});

		el.addEventListener('waiting', () => {
			if (!this.intentionalStop && this.status === 'playing') {
				this.status = 'loading';
			}
		});

		el.addEventListener('pause', () => {
			// Ignore queued 'pause' events triggered while switching from one station to another
			if (this.switchingStream) return;

			if (this.intentionalStop && this.status !== 'idle') {
				this.status = 'paused';
				this.syncMediaSessionPlaybackState('paused');
			} else if (!this.intentionalStop && this.status === 'playing' && el.paused) {
				this.status = 'paused';
				this.syncMediaSessionPlaybackState('paused');
			}
		});

		el.addEventListener('error', () => {
			if (this.intentionalStop || this.switchingStream || !el.getAttribute('src')) return;
			if (this.status === 'loading' || this.status === 'playing') {
				this.status = 'error';
				this.errorMessage = 'Stream sedang offline atau gangguan jaringan.';
				this.syncMediaSessionPlaybackState('none');
			}
		});

		this.audio = el;
		return el;
	}

	setStations(list: StationItem[]) {
		const playable = list.filter((s) => Boolean(s.streamUrl));
		if (playable.length > 0) {
			this.stations = playable;
			if (this.currentStation) {
				const updated = playable.find((s) => s.id === this.currentStation?.id);
				if (updated && this.status === 'idle') {
					this.currentStation = updated;
				}
			} else {
				this.currentStation = playable[0];
			}
		}
	}

	get isPlaying() {
		return this.status === 'playing';
	}

	get isLoading() {
		return this.status === 'loading';
	}

	isStationActive(id: string) {
		return this.currentStation?.id === id && (this.status === 'playing' || this.status === 'loading');
	}

	async playStation(station: StationItem) {
		if (!station.streamUrl) return;

		const audio = this.ensureAudio();
		const isSame = this.currentStation?.id === station.id;

		// Tapping the currently playing/loading station stops it
		if (isSame && (this.status === 'playing' || this.status === 'loading')) {
			this.pause();
			return;
		}

		const reqId = ++this.requestId;
		this.switchingStream = true;
		this.intentionalStop = false;
		this.errorMessage = '';
		this.currentStation = station;
		this.status = 'loading';

		try {
			localStorage.setItem(LAST_STATION_KEY, JSON.stringify(station));
		} catch {
			// Ignore storage errors
		}

		if (!audio) return;

		if (!audio.paused) {
			audio.pause();
		}

		audio.src = station.streamUrl;
		audio.volume = this.muted ? 0 : this.volume;
		audio.load();
		this.updateMediaSessionMetadata(station);

		try {
			await audio.play();
			if (reqId !== this.requestId) return;
			this.switchingStream = false;
			this.status = 'playing';
			this.errorMessage = '';
			this.syncMediaSessionPlaybackState('playing');
		} catch (err: any) {
			if (reqId !== this.requestId) return;
			this.switchingStream = false;

			if (err?.name === 'AbortError') {
				if (!audio.paused) {
					this.status = 'playing';
				}
				return;
			}

			this.status = 'error';
			this.errorMessage = 'Siaran tidak dapat diputar saat ini.';
			this.syncMediaSessionPlaybackState('none');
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
		this.errorMessage = '';

		if (this.audio) {
			this.audio.pause();
			this.audio.removeAttribute('src');
			this.audio.load();
		}

		this.status = 'paused';
		this.syncMediaSessionPlaybackState('paused');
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
		if (this.audio) {
			this.audio.volume = this.muted ? 0 : clamped;
		}
		try {
			localStorage.setItem(VOLUME_KEY, String(clamped));
		} catch {
			// Ignore
		}
	}

	toggleMute() {
		this.muted = !this.muted;
		if (this.audio) {
			this.audio.volume = this.muted ? 0 : this.volume;
		}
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

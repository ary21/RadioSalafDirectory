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

	bindAudio(el: HTMLAudioElement | null) {
		this.audio = el;
		if (this.audio) {
			this.audio.volume = this.muted ? 0 : this.volume;
		}
	}

	setStations(list: StationItem[]) {
		const playable = list.filter((s) => Boolean(s.streamUrl));
		if (playable.length > 0) {
			this.stations = playable;
			// Refresh currentStation metadata if it exists in list, or set default highlight
			if (this.currentStation) {
				const updated = playable.find((s) => s.id === this.currentStation?.id);
				if (updated) this.currentStation = updated;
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
		this.errorMessage = '';

		const isSame = this.currentStation?.id === station.id;
		this.currentStation = station;

		try {
			localStorage.setItem(LAST_STATION_KEY, JSON.stringify(station));
		} catch {
			// Ignore storage errors
		}

		if (!this.audio) return;

		if (isSame && this.status === 'playing') {
			this.pause();
			return;
		}

		this.status = 'loading';
		// Force reload stream so live radio catches up to live edge instead of stale buffer
		this.audio.src = station.streamUrl;
		this.audio.volume = this.muted ? 0 : this.volume;
		this.updateMediaSessionMetadata(station);

		try {
			await this.audio.play();
			this.status = 'playing';
		} catch {
			this.status = 'error';
			this.errorMessage = 'Siaran tidak dapat diputar saat ini.';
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
		if (this.audio) {
			this.audio.pause();
			// Detach live stream connection when paused to save mobile data
			this.audio.removeAttribute('src');
			this.audio.load();
		}
		if (this.status === 'playing' || this.status === 'loading') {
			this.status = 'paused';
		}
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

	onAudioPlaying = () => {
		this.status = 'playing';
		this.errorMessage = '';
	};

	onAudioWaiting = () => {
		if (this.status === 'playing') {
			this.status = 'loading';
		}
	};

	onAudioError = () => {
		if (this.status === 'loading' || this.status === 'playing') {
			this.status = 'error';
			this.errorMessage = 'Stream sedang offline atau gangguan jaringan.';
		}
	};

	private updateMediaSessionMetadata(station: StationItem) {
		if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
		try {
			navigator.mediaSession.metadata = new MediaMetadata({
				title: station.name,
				artist: [station.city, station.frequencyLabel].filter(Boolean).join(' • ') || 'Radio Dakwah Sunnah',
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

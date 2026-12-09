export type BackgroundId = 'makkah' | 'madinah' | 'masjid-night' | 'custom';

export interface BackgroundPreset {
	id: Exclude<BackgroundId, 'custom'>;
	label: string;
	subtitle: string;
	url: string;
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
	{
		id: 'makkah',
		label: 'Makkah',
		subtitle: 'Masjidil Haram (Siang)',
		url: '/backgrounds/makkah.jpg'
	},
	{
		id: 'madinah',
		label: 'Madinah',
		subtitle: 'Masjid Nabawi (Siang)',
		url: '/backgrounds/madinah.jpg'
	},
	{
		id: 'masjid-night',
		label: 'Masjid Cerah',
		subtitle: 'Kubah & Langit Pagi',
		url: '/backgrounds/masjid-night.jpg'
	}
];

const BG_SELECTED_KEY = 'radiosalaf:bgSelected';
const BG_DIM_KEY = 'radiosalaf:bgDimV2';
const PLAYER_TRANSPARENCY_KEY = 'radiosalaf:playerTransparency';
const SKY_ANIM_KEY = 'radiosalaf:skyAnimation';
const IDB_NAME = 'radiosalaf-frontend-db';
const IDB_STORE = 'custom-assets';
const IDB_CUSTOM_BG_KEY = 'user-background';

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(IDB_NAME, 1);
		req.onupgradeneeded = () => {
			const db = req.result;
			if (!db.objectStoreNames.contains(IDB_STORE)) {
				db.createObjectStore(IDB_STORE);
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

async function saveBlobToIdb(blob: Blob): Promise<void> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(IDB_STORE, 'readwrite');
		tx.objectStore(IDB_STORE).put(blob, IDB_CUSTOM_BG_KEY);
		tx.oncomplete = () => {
			db.close();
			resolve();
		};
		tx.onerror = () => {
			db.close();
			reject(tx.error);
		};
	});
}

async function loadBlobFromIdb(): Promise<Blob | null> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(IDB_STORE, 'readonly');
		const req = tx.objectStore(IDB_STORE).get(IDB_CUSTOM_BG_KEY);
		req.onsuccess = () => {
			db.close();
			resolve((req.result as Blob) ?? null);
		};
		req.onerror = () => {
			db.close();
			reject(req.error);
		};
	});
}

async function deleteBlobFromIdb(): Promise<void> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(IDB_STORE, 'readwrite');
		tx.objectStore(IDB_STORE).delete(IDB_CUSTOM_BG_KEY);
		tx.oncomplete = () => {
			db.close();
			resolve();
		};
		tx.onerror = () => {
			db.close();
			reject(tx.error);
		};
	});
}

async function compressImageFile(file: File, maxDimension = 1920, quality = 0.84): Promise<Blob> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		const tempUrl = URL.createObjectURL(file);
		img.onload = () => {
			URL.revokeObjectURL(tempUrl);
			let { width, height } = img;
			if (width > maxDimension || height > maxDimension) {
				const ratio = Math.min(maxDimension / width, maxDimension / height);
				width = Math.round(width * ratio);
				height = Math.round(height * ratio);
			}
			const canvas = document.createElement('canvas');
			canvas.width = width;
			canvas.height = height;
			const ctx = canvas.getContext('2d');
			if (!ctx) {
				resolve(file);
				return;
			}
			ctx.drawImage(img, 0, 0, width, height);
			canvas.toBlob(
				(blob) => {
					if (blob) resolve(blob);
					else resolve(file);
				},
				'image/jpeg',
				quality
			);
		};
		img.onerror = () => {
			URL.revokeObjectURL(tempUrl);
			reject(new Error('Gagal membaca file gambar.'));
		};
		img.src = tempUrl;
	});
}

class BackgroundStore {
	selectedId = $state<BackgroundId>('makkah');
	customUrl = $state<string | null>(null);
	/** Overlay darkness: default 0.18 so daytime backgrounds look bright & vivid */
	dim = $state<number>(0.18);
	/** Player transparency: 0 = solid card (0%), 0.95 = crystal transparent (95%) */
	playerTransparency = $state<number>(0.45);
	/** Ambient sky animation (clouds + flying birds) */
	skyAnimation = $state<boolean>(true);
	modalOpen = $state<boolean>(false);
	uploading = $state<boolean>(false);
	uploadError = $state<string>('');

	private initialized = false;

	get activeUrl(): string {
		if (this.selectedId === 'custom' && this.customUrl) {
			return this.customUrl;
		}
		const found = BACKGROUND_PRESETS.find((p) => p.id === this.selectedId);
		return found ? found.url : BACKGROUND_PRESETS[0].url;
	}

	/** Computed inline style for glassmorphism player card based on user's transparency setting */
	get playerCardStyle(): string {
		const t = Math.max(0, Math.min(0.95, this.playerTransparency));
		// At t=0 -> alpha 0.92, blur 22px; at t=0.45 -> alpha 0.50, blur 12px; at t=0.95 -> alpha 0.05, blur 2px
		const alpha = Math.max(0.04, +(0.92 * (1 - t)).toFixed(3));
		const blurPx = Math.max(1, Math.round(22 * (1 - t * 0.9)));
		const borderAlpha = +(0.12 + (1 - t) * 0.14).toFixed(3);
		return `background-color: rgba(8, 22, 17, ${alpha}); backdrop-filter: blur(${blurPx}px); -webkit-backdrop-filter: blur(${blurPx}px); border-color: rgba(255, 255, 255, ${borderAlpha});`;
	}

	async init() {
		if (this.initialized || typeof window === 'undefined') return;
		this.initialized = true;

		try {
			const savedDim = localStorage.getItem(BG_DIM_KEY);
			if (savedDim !== null) {
				const parsed = parseFloat(savedDim);
				if (!Number.isNaN(parsed) && parsed >= 0.05 && parsed <= 0.85) {
					this.dim = parsed;
				}
			}

			const savedTrans = localStorage.getItem(PLAYER_TRANSPARENCY_KEY);
			if (savedTrans !== null) {
				const parsed = parseFloat(savedTrans);
				if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 0.95) {
					this.playerTransparency = parsed;
				}
			}

			const savedAnim = localStorage.getItem(SKY_ANIM_KEY);
			if (savedAnim !== null) {
				this.skyAnimation = savedAnim !== 'false';
			}

			const savedId = localStorage.getItem(BG_SELECTED_KEY) as BackgroundId | null;

			if ('indexedDB' in window) {
				const blob = await loadBlobFromIdb();
				if (blob) {
					this.customUrl = URL.createObjectURL(blob);
				}
			}

			if (savedId === 'custom' && this.customUrl) {
				this.selectedId = 'custom';
			} else if (savedId && BACKGROUND_PRESETS.some((p) => p.id === savedId)) {
				this.selectedId = savedId;
			} else {
				this.selectedId = 'makkah';
			}
		} catch {
			this.selectedId = 'makkah';
		}
	}

	selectPreset(id: BackgroundId) {
		if (id === 'custom' && !this.customUrl) return;
		this.selectedId = id;
		this.uploadError = '';
		try {
			localStorage.setItem(BG_SELECTED_KEY, id);
		} catch {
			// Ignore
		}
	}

	setDim(value: number) {
		const clamped = Math.max(0.05, Math.min(0.85, value));
		this.dim = clamped;
		try {
			localStorage.setItem(BG_DIM_KEY, String(clamped));
		} catch {
			// Ignore
		}
	}

	setPlayerTransparency(value: number) {
		const clamped = Math.max(0, Math.min(0.95, value));
		this.playerTransparency = clamped;
		try {
			localStorage.setItem(PLAYER_TRANSPARENCY_KEY, String(clamped));
		} catch {
			// Ignore
		}
	}

	setSkyAnimation(enabled: boolean) {
		this.skyAnimation = enabled;
		try {
			localStorage.setItem(SKY_ANIM_KEY, String(enabled));
		} catch {
			// Ignore
		}
	}

	async uploadCustom(file: File) {
		if (!file.type.startsWith('image/')) {
			this.uploadError = 'Pilih file berformat gambar (JPG, PNG, WEBP).';
			return;
		}
		this.uploading = true;
		this.uploadError = '';
		try {
			const compressed = await compressImageFile(file);
			await saveBlobToIdb(compressed);
			if (this.customUrl) {
				URL.revokeObjectURL(this.customUrl);
			}
			this.customUrl = URL.createObjectURL(compressed);
			this.selectedId = 'custom';
			localStorage.setItem(BG_SELECTED_KEY, 'custom');
		} catch {
			this.uploadError = 'Gagal menyimpan gambar di browser.';
		} finally {
			this.uploading = false;
		}
	}

	async removeCustom() {
		try {
			await deleteBlobFromIdb();
		} catch {
			// Ignore
		}
		if (this.customUrl) {
			URL.revokeObjectURL(this.customUrl);
			this.customUrl = null;
		}
		if (this.selectedId === 'custom') {
			this.selectPreset('makkah');
		}
	}
}

export const bgStore = new BackgroundStore();

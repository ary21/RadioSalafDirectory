<script lang="ts">
	import { onMount } from 'svelte';
	import { player } from '$lib/stores/player.svelte';
	import AudioWaveEqualizer from '$lib/components/AudioWaveEqualizer.svelte';

	const POS_STORAGE_KEY = 'radiosalaf:mobilePlayerOffset';

	// Offset relative to default anchored bottom-center position (default -36px y so it clears bottom badges out of the box)
	let offsetX = $state(0);
	let offsetY = $state(-36);
	let isDragging = $state(false);

	let cardEl = $state<HTMLDivElement | null>(null);

	let activePointerId: number | null = null;
	let startClientX = 0;
	let startClientY = 0;
	let startOffsetX = 0;
	let startOffsetY = 0;
	let movedBeyondThreshold = false;

	function clampOffsets(nextX: number, nextY: number): { x: number; y: number } {
		if (typeof window === 'undefined' || !cardEl) {
			return { x: nextX, y: nextY };
		}
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const rect = cardEl.getBoundingClientRect();
		const cardW = rect.width || Math.min(vw - 24, 512);
		const cardH = rect.height || 76;

		// Base position before transform is horizontally centered, bottom: 12px
		const maxHoriz = Math.max(0, (vw - cardW) / 2 - 8);
		const clampedX = Math.max(-maxHoriz, Math.min(maxHoriz, nextX));

		// Allow moving up almost to the top navbar (top >= 68px) and down to bottom (bottom >= 8px)
		const minOffsetY = -(vh - cardH - 68);
		const maxOffsetY = 4;
		const clampedY = Math.max(minOffsetY, Math.min(maxOffsetY, nextY));

		return { x: Math.round(clampedX), y: Math.round(clampedY) };
	}

	onMount(() => {
		try {
			const raw = localStorage.getItem(POS_STORAGE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw);
				if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
					const clamped = clampOffsets(parsed.x, parsed.y);
					offsetX = clamped.x;
					offsetY = clamped.y;
				}
			}
		} catch {
			// Ignore storage errors
		}

		const handleResize = () => {
			const clamped = clampOffsets(offsetX, offsetY);
			offsetX = clamped.x;
			offsetY = clamped.y;
		};
		window.addEventListener('resize', handleResize);
		return () => window.removeEventListener('resize', handleResize);
	});

	function onPointerDown(e: PointerEvent) {
		// Ignore right-clicks
		if (e.button !== 0 && e.pointerType === 'mouse') return;

		activePointerId = e.pointerId;
		startClientX = e.clientX;
		startClientY = e.clientY;
		startOffsetX = offsetX;
		startOffsetY = offsetY;
		movedBeyondThreshold = false;
	}

	function onPointerMove(e: PointerEvent) {
		if (activePointerId !== e.pointerId) return;

		const dx = e.clientX - startClientX;
		const dy = e.clientY - startClientY;

		if (!movedBeyondThreshold) {
			if (Math.hypot(dx, dy) < 6) return;
			movedBeyondThreshold = true;
			isDragging = true;
			try {
				cardEl?.setPointerCapture(e.pointerId);
			} catch {
				// Ignore
			}
		}

		e.preventDefault();
		const clamped = clampOffsets(startOffsetX + dx, startOffsetY + dy);
		offsetX = clamped.x;
		offsetY = clamped.y;
	}

	function finishPointer(e: PointerEvent) {
		if (activePointerId !== e.pointerId) return;

		if (movedBeyondThreshold) {
			try {
				if (cardEl?.hasPointerCapture(e.pointerId)) {
					cardEl.releasePointerCapture(e.pointerId);
				}
				localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({ x: offsetX, y: offsetY }));
			} catch {
				// Ignore
			}
			// Keep movedBeyondThreshold true briefly so click handlers triggered on pointerup are suppressed
			setTimeout(() => {
				movedBeyondThreshold = false;
			}, 60);
		}

		isDragging = false;
		activePointerId = null;
	}

	function handleExpandClick() {
		if (movedBeyondThreshold) return;
		player.expanded = true;
	}

	function handleTogglePlay(e: MouseEvent) {
		e.stopPropagation();
		if (movedBeyondThreshold) return;
		player.togglePlay();
	}

	function handleNext(e: MouseEvent) {
		e.stopPropagation();
		if (movedBeyondThreshold) return;
		player.nextStation();
	}
</script>

{#if player.currentStation}
	<div class="fixed bottom-3 inset-x-0 z-[60] lg:hidden px-3 pb-safe pointer-events-none">
		<div
			bind:this={cardEl}
			role="region"
			aria-label="Pemutar radio melayang"
			onpointerdown={onPointerDown}
			onpointermove={onPointerMove}
			onpointerup={finishPointer}
			onpointercancel={finishPointer}
			style="transform: translate3d({offsetX}px, {offsetY}px, 0); touch-action: none;"
			class="max-w-lg mx-auto pointer-events-auto rounded-2xl bg-[#0d1914]/94 backdrop-blur-2xl border shadow-2xl shadow-black/75 px-2.5 pt-1.5 pb-2 flex flex-col select-none
				{isDragging
					? 'border-[#52B788]/70 scale-[1.02] cursor-grabbing'
					: 'border-white/15 transition-shadow duration-200'}"
		>
			<!-- Drag Handle Grip Pill -->
			<div
				class="w-full flex items-center justify-center py-1 cursor-grab active:cursor-grabbing"
				title="Geser untuk memindahkan posisi pemutar"
			>
				<span class="w-9 h-1 rounded-full bg-white/25"></span>
			</div>

			<!-- Compact Live Wave Equalizer right above mobile Play button once sound starts -->
			<AudioWaveEqualizer bars={24} height={20} compact={true} />

			<div class="flex items-center gap-3">
				<!-- Tap area to open Full Now Playing Sheet -->
				<button
					type="button"
					onclick={handleExpandClick}
					class="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
				>
					<div class="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-emerald-950 flex items-center justify-center">
						<img src="/icons/icon.svg" alt="" class="w-11 h-11 object-cover pointer-events-none" draggable="false" />
						{#if player.isLoading}
							<span class="absolute inset-0 bg-black/45 flex items-center justify-center">
								<span class="w-5 h-5 rounded-full border-2 border-white border-t-transparent animate-spin"></span>
							</span>
						{/if}
					</div>

					<div class="min-w-0 flex-1">
						<div class="flex items-center gap-1.5">
							{#if player.isPlaying}
								<span class="inline-flex h-2 w-2 rounded-full bg-[#52B788] shrink-0 animate-pulse"></span>
							{/if}
							<p class="text-sm font-bold text-white truncate leading-tight">
								{player.currentStation.name}
							</p>
						</div>
						<p class="text-[11px] text-emerald-300/80 truncate mt-0.5">
							{#if player.errorMessage}
								<span class="text-rose-300">{player.errorMessage}</span>
							{:else if player.status === 'loading'}
								Menghubungkan siaran...
							{:else if player.status === 'playing'}
								Sedang diputar • {player.currentStation.city || 'Live'}
							{:else if player.status === 'paused'}
								Siaran dihentikan • Ketuk untuk putar
							{:else}
								{[player.currentStation.city, player.currentStation.frequencyLabel].filter(Boolean).join(' • ') || 'Ketuk untuk memutar'}
							{/if}
						</p>
					</div>
				</button>

				<div class="flex items-center gap-1.5 shrink-0 pr-0.5">
					<button
						type="button"
						onclick={handleTogglePlay}
						class="w-10 h-10 rounded-full bg-gradient-to-tr from-[#2D8A60] to-[#52B788] text-white flex items-center justify-center shadow-md shadow-emerald-500/30 active:scale-90 transition cursor-pointer"
						aria-label={player.isPlaying ? 'Jeda radio' : 'Putar radio'}
					>
						{#if player.isLoading}
							<svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
								<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"></circle>
								<path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
							</svg>
						{:else if player.isPlaying}
							<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
								<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
							</svg>
						{:else}
							<svg class="w-5 h-5 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
								<path d="M8 5v14l11-7z" />
							</svg>
						{/if}
					</button>

					<button
						type="button"
						onclick={handleNext}
						class="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 text-white/85 flex items-center justify-center active:scale-90 transition cursor-pointer"
						aria-label="Stasiun berikutnya"
					>
						<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
							<path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
						</svg>
					</button>
				</div>
			</div>
		</div>
	</div>
{/if}

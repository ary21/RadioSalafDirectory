<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fly, fade } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { player, type StationItem } from '$lib/stores/player.svelte';
	import { bgStore } from '$lib/stores/background.svelte';
	import ScenicBackground from '$lib/components/ScenicBackground.svelte';
	import BackgroundSettingsModal from '$lib/components/BackgroundSettingsModal.svelte';
	import ChromeExtensionModal from '$lib/components/ChromeExtensionModal.svelte';
	import AudioWaveEqualizer from '$lib/components/AudioWaveEqualizer.svelte';

	let { data }: { data: { stations: StationItem[]; filters: { q: string; city: string; tag: string } } } = $props();

	let searchQuery = $state('');
	let selectedChip = $state('Semua');
	let installPromptEvent = $state<any>(null);
	let mobileMenuOpen = $state(false);
	let extensionModalOpen = $state(false);

	// Mobile primary player + swipe-up station drawer states
	let stationDrawerOpen = $state(false);
	let showTransparencySlider = $state(false);

	// Touch gesture state for swipe-up (open) & swipe-down (close drawer)
	let mainTouchStartX = 0;
	let mainTouchStartY = 0;
	let mainTouchTracking = false;

	let drawerScrollEl = $state<HTMLDivElement | null>(null);
	let drawerDragY = $state(0);
	let isDraggingDrawer = $state(false);
	let drawerTouchStartY = 0;
	let drawerTouchStartX = 0;
	let drawerCanPullClose = false;

	// Sync initial URL filters if present
	$effect(() => {
		const initial = [data.filters?.q, data.filters?.city, data.filters?.tag].filter(Boolean).join(' ');
		if (initial && !untrack(() => searchQuery)) {
			searchQuery = initial;
		}
	});

	// Register station list into persistent player store
	$effect(() => {
		const list = data.stations;
		if (list) {
			player.setStations(list);
		}
	});

	onMount(() => {
		const handler = (e: Event) => {
			e.preventDefault();
			installPromptEvent = e;
		};
		window.addEventListener('beforeinstallprompt', handler);
		return () => window.removeEventListener('beforeinstallprompt', handler);
	});

	async function triggerInstallPwa() {
		if (!installPromptEvent) return;
		installPromptEvent.prompt();
		await installPromptEvent.userChoice.catch(() => {});
		installPromptEvent = null;
	}

	// Build dynamic quick-filter chips from existing tags & cities
	let categoryChips = $derived.by(() => {
		const chips = new Set<string>(['Semua']);
		for (const s of data.stations ?? []) {
			if (s.tags) {
				for (const raw of s.tags.split(',')) {
					const clean = raw.trim();
					if (clean && chips.size < 9) {
						chips.add(clean.charAt(0).toUpperCase() + clean.slice(1));
					}
				}
			}
		}
		for (const s of data.stations ?? []) {
			if (s.city && chips.size < 11) {
				chips.add(s.city.trim());
			}
		}
		return Array.from(chips);
	});

	let filteredStations = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		const chip = selectedChip === 'Semua' ? '' : selectedChip.toLowerCase();

		return (data.stations ?? []).filter((s) => {
			const haystack = [s.name, s.city, s.frequencyLabel, s.tags].filter(Boolean).join(' ').toLowerCase();
			const matchesSearch = !q || haystack.includes(q);
			const matchesChip = !chip || haystack.includes(chip);
			return matchesSearch && matchesChip;
		});
	});

	function getInitials(name: string): string {
		const words = name.replace(/^radio\s+/i, '').trim().split(/\s+/);
		if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
		return (words[0]?.slice(0, 2) || 'RS').toUpperCase();
	}

	// Swipe up anywhere on mobile main stage to open station list drawer
	function handleMainTouchStart(e: TouchEvent) {
		if (stationDrawerOpen || e.touches.length !== 1) return;
		const target = e.target as HTMLElement | null;
		if (target?.closest('input[type="range"]')) {
			mainTouchTracking = false;
			return;
		}
		mainTouchStartX = e.touches[0].clientX;
		mainTouchStartY = e.touches[0].clientY;
		mainTouchTracking = true;
	}

	function handleMainTouchEnd(e: TouchEvent) {
		if (!mainTouchTracking || stationDrawerOpen) return;
		mainTouchTracking = false;
		const touch = e.changedTouches[0];
		if (!touch) return;

		const dx = touch.clientX - mainTouchStartX;
		const dy = touch.clientY - mainTouchStartY;

		// Upward swipe of at least 42px
		if (dy < -42 && Math.abs(dy) > Math.abs(dx) * 1.15) {
			stationDrawerOpen = true;
		}
	}

	// Swipe down on the station drawer handle (or when list scrolled to top) to close drawer
	function handleDrawerTouchStart(e: TouchEvent, fromHandle = false) {
		if (e.touches.length !== 1) return;
		const target = e.target as HTMLElement | null;
		if (target?.closest('input')) {
			drawerCanPullClose = false;
			return;
		}
		drawerTouchStartY = e.touches[0].clientY;
		drawerTouchStartX = e.touches[0].clientX;
		const atTop = !drawerScrollEl || drawerScrollEl.scrollTop <= 2;
		drawerCanPullClose = fromHandle || atTop;
		drawerDragY = 0;
		isDraggingDrawer = false;
	}

	function handleDrawerTouchMove(e: TouchEvent) {
		if (!drawerCanPullClose || e.touches.length !== 1) return;
		const dy = e.touches[0].clientY - drawerTouchStartY;
		const dx = e.touches[0].clientX - drawerTouchStartX;

		if (dy > 8 && dy > Math.abs(dx)) {
			isDraggingDrawer = true;
			drawerDragY = Math.min(420, dy * 0.88);
			if (e.cancelable) e.preventDefault();
		} else if (dy < -6 && !isDraggingDrawer) {
			// User is scrolling downward into the station list
			drawerCanPullClose = false;
		}
	}

	function handleDrawerTouchEnd() {
		if (!isDraggingDrawer) {
			drawerCanPullClose = false;
			return;
		}
		const shouldClose = drawerDragY > 72;
		drawerDragY = 0;
		isDraggingDrawer = false;
		drawerCanPullClose = false;
		if (shouldClose) {
			stationDrawerOpen = false;
		}
	}

	function handleStationSelect(s: StationItem, fromMobileDrawer: boolean) {
		if (!s.streamUrl) return;
		const willStartNewOrResume = player.currentStation?.id !== s.id || !player.isPlaying;
		player.togglePlay(s);
		if (fromMobileDrawer && willStartNewOrResume) {
			stationDrawerOpen = false;
		}
	}
</script>

<svelte:head>
	<title>Radio Sunnah Salafy — Streaming Kajian & Murottal</title>
</svelte:head>

{#snippet stationBrowser(fromMobileDrawer: boolean)}
	<!-- Search Input -->
	<div class="relative mb-3">
		<svg
			class="w-4 h-4 text-white/50 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
			fill="none"
			stroke="currentColor"
			stroke-width="2.3"
			viewBox="0 0 24 24"
		>
			<path stroke-linecap="round" stroke-linejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.602 10.602Z" />
		</svg>
		<input
			type="search"
			bind:value={searchQuery}
			placeholder="Cari radio, kota, kajian, murottal..."
			aria-label="Cari stasiun radio"
			class="w-full pl-11 pr-10 py-3 rounded-2xl bg-[#0b1511]/80 backdrop-blur-xl border border-white/15 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#52B788] focus:ring-2 focus:ring-[#52B788]/25 transition"
		/>
		{#if searchQuery}
			<button
				type="button"
				onclick={() => (searchQuery = '')}
				class="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white/12 hover:bg-white/20 flex items-center justify-center text-white/75 cursor-pointer"
				aria-label="Hapus pencarian"
			>
				<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
				</svg>
			</button>
		{/if}
	</div>

	<!-- Horizontal Category & City Chips -->
	{#if categoryChips.length > 1}
		<div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-3">
			{#each categoryChips as chip (chip)}
				{@const active = selectedChip === chip}
				<button
					type="button"
					onclick={() => (selectedChip = chip)}
					class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer
						{active
							? 'bg-gradient-to-r from-[#2D8A60] to-[#52B788] text-white shadow-md shadow-emerald-500/25'
							: 'bg-[#0b1511]/75 hover:bg-white/14 text-white/80 border border-white/12 backdrop-blur-md'}"
				>
					{chip}
				</button>
			{/each}
		</div>
	{/if}

	<!-- Section Label -->
	<div class="flex items-center justify-between px-1 mb-2.5">
		<h2 class="text-xs font-bold uppercase tracking-wider text-white/80 drop-shadow">
			Daftar Stasiun ({filteredStations.length})
		</h2>
		{#if searchQuery || selectedChip !== 'Semua'}
			<button
				type="button"
				onclick={() => {
					searchQuery = '';
					selectedChip = 'Semua';
				}}
				class="text-xs font-semibold text-[#52B788] hover:underline cursor-pointer"
			>
				Reset
			</button>
		{/if}
	</div>

	<!-- Station List -->
	{#if filteredStations.length > 0}
		<div class="space-y-2.5">
			{#each filteredStations as s (s.id)}
				{@const isCurrent = player.currentStation?.id === s.id}
				{@const isActive = isCurrent && (player.isPlaying || player.isLoading)}
				<div
					class="group flex items-center gap-3.5 p-3 rounded-2xl backdrop-blur-xl transition-all duration-200 border
						{isActive
							? 'bg-emerald-950/75 border-[#52B788]/65 shadow-lg shadow-emerald-950/40'
							: isCurrent
								? 'bg-[#0b1511]/88 border-white/25'
								: 'bg-[#0b1511]/78 hover:bg-[#0b1511]/90 border-white/12'}"
				>
					<!-- Station Avatar / Equalizer -->
					<button
						type="button"
						disabled={!s.streamUrl}
						onclick={() => handleStationSelect(s, fromMobileDrawer)}
						class="relative w-12 h-12 rounded-xl shrink-0 flex items-center justify-center font-bold text-sm transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed
							{isActive
								? 'bg-gradient-to-br from-[#52B788] to-[#2D8A60] text-white shadow-md shadow-emerald-500/25'
								: 'bg-white/10 text-emerald-200 group-hover:bg-white/15'}"
						aria-label="Putar {s.name}"
					>
						{#if isCurrent && player.isLoading}
							<svg class="w-5 h-5 animate-spin text-white" fill="none" viewBox="0 0 24 24">
								<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"></circle>
								<path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
							</svg>
						{:else if isCurrent && player.isPlaying}
							<div class="flex items-end gap-0.5 h-4" aria-hidden="true">
								<span class="w-1 h-3 bg-white rounded-full eq-bar eq-bar-1"></span>
								<span class="w-1 h-4 bg-white rounded-full eq-bar eq-bar-2"></span>
								<span class="w-1 h-2.5 bg-white rounded-full eq-bar eq-bar-3"></span>
								<span class="w-1 h-3.5 bg-white rounded-full eq-bar eq-bar-4"></span>
							</div>
						{:else}
							<span>{getInitials(s.name)}</span>
						{/if}
					</button>

					<!-- Station Details -->
					<button
						type="button"
						disabled={!s.streamUrl}
						onclick={() => handleStationSelect(s, fromMobileDrawer)}
						class="flex-1 min-w-0 text-left cursor-pointer disabled:cursor-not-allowed"
					>
						<div class="flex items-center gap-2">
							<h3 class="font-bold text-[15px] text-white truncate leading-snug">
								{s.name}
							</h3>
							{#if isCurrent && player.isPlaying}
								<span class="shrink-0 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-[#52B788]/20 text-[#52B788]">
									Live
								</span>
							{/if}
						</div>

						<div class="flex items-center gap-1.5 text-xs text-white/65 truncate mt-0.5">
							{#if s.city}
								<span>{s.city}</span>
							{/if}
							{#if s.city && s.frequencyLabel}
								<span>•</span>
							{/if}
							{#if s.frequencyLabel}
								<span class="text-emerald-300/90 font-medium">{s.frequencyLabel}</span>
							{/if}
							{#if !s.city && !s.frequencyLabel}
								<span>Streaming Online</span>
							{/if}
						</div>

						{#if s.tags}
							<div class="flex items-center gap-1 mt-1.5 overflow-hidden">
								{#each s.tags.split(',').slice(0, 3) as rawTag}
									{#if rawTag.trim()}
										<span class="text-[10px] px-2 py-0.5 rounded-md bg-white/[0.08] text-white/70 truncate">
											#{rawTag.trim()}
										</span>
									{/if}
								{/each}
							</div>
						{/if}
					</button>

					<!-- Right Action Buttons -->
					<div class="flex items-center gap-1.5 shrink-0">
						{#if s.websiteUrl}
							<a
								href={s.websiteUrl}
								target="_blank"
								rel="noopener noreferrer"
								class="w-8 h-8 rounded-full hover:bg-white/12 flex items-center justify-center text-white/50 hover:text-white/90 transition"
								title="Situs Resmi"
								aria-label="Situs web {s.name}"
							>
								<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
								</svg>
							</a>
						{/if}

						{#if s.streamUrl}
							<button
								type="button"
								onclick={() => handleStationSelect(s, fromMobileDrawer)}
								class="w-10 h-10 rounded-full flex items-center justify-center transition active:scale-90 cursor-pointer
									{isActive
										? 'bg-gradient-to-tr from-[#2D8A60] to-[#52B788] text-white shadow-md shadow-emerald-500/30'
										: 'bg-white/12 hover:bg-[#52B788] text-white'}"
								aria-label={isCurrent && player.isPlaying ? `Jeda ${s.name}` : `Putar ${s.name}`}
							>
								{#if isCurrent && player.isLoading}
									<svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
										<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"></circle>
										<path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
									</svg>
								{:else if isCurrent && player.isPlaying}
									<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
										<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
									</svg>
								{:else}
									<svg class="w-4 h-4 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
										<path d="M8 5v14l11-7z" />
									</svg>
								{/if}
							</button>
						{:else}
							<span class="text-[11px] text-white/40 px-2 italic">Offline</span>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{:else}
		<div class="rounded-3xl bg-[#0b1511]/80 backdrop-blur-xl border border-white/12 p-8 text-center">
			<img src="/icons/icon.svg" alt="" class="w-12 h-12 mx-auto rounded-2xl opacity-60 mb-3" />
			<h3 class="text-base font-bold text-white">Stasiun Tidak Ditemukan</h3>
			<p class="text-xs text-white/60 mt-1 mb-4">
				Tidak ada stasiun yang cocok dengan kata kunci atau kategori yang dipilih.
			</p>
			<button
				type="button"
				onclick={() => {
					searchQuery = '';
					selectedChip = 'Semua';
				}}
				class="px-4 py-2 rounded-full bg-[#52B788] text-[#06130d] text-xs font-bold cursor-pointer"
			>
				Tampilkan Semua Radio
			</button>
		</div>
	{/if}
{/snippet}

{#snippet playerCard(isMobileMain: boolean)}
	<div
		class="rounded-3xl border shadow-2xl shadow-black/45 transition-colors duration-200 {isMobileMain ? 'p-5 sm:p-6' : 'p-6'}"
		style={bgStore.playerCardStyle}
	>
		<!-- Top Status + Quick Transparency Controls -->
		<div class="flex items-center justify-between gap-2 mb-4">
			<span
				class="text-[11px] font-bold uppercase tracking-widest flex items-center gap-2 drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]
					{player.status === 'error' ? 'text-rose-200' : 'text-emerald-200'}"
			>
				{#if player.status === 'playing'}
					<span class="relative flex h-2.5 w-2.5">
						<span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#52B788] opacity-80"></span>
						<span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#52B788]"></span>
					</span>
					Sedang Diputar
				{:else if player.status === 'loading'}
					<span class="w-2.5 h-2.5 rounded-full border-2 border-[#52B788] border-t-transparent animate-spin"></span>
					Menghubungkan...
				{:else if player.status === 'paused'}
					<span class="inline-flex h-2 w-2 rounded-full bg-amber-300"></span>
					Siaran Dihentikan
				{:else if player.status === 'error'}
					<span class="inline-flex h-2 w-2 rounded-full bg-rose-400"></span>
					Gangguan Stream
				{:else}
					Siap Diputar
				{/if}
			</span>

			<div class="flex items-center gap-1.5">
				<!-- Inline Player Transparency Adjuster Toggle -->
				<button
					type="button"
					onclick={() => (showTransparencySlider = !showTransparencySlider)}
					class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer
						{showTransparencySlider
							? 'bg-[#52B788] text-[#06130d] border-[#52B788]'
							: 'bg-black/30 hover:bg-black/45 text-white/90 border-white/18'}"
					title="Atur Transparansi Player"
				>
					<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75" />
					</svg>
					<span>{Math.round(bgStore.playerTransparency * 100)}%</span>
				</button>

				{#if player.currentStation?.websiteUrl}
					<a
						href={player.currentStation.websiteUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="w-7 h-7 rounded-full bg-black/30 hover:bg-black/45 border border-white/18 flex items-center justify-center text-white/90 transition"
						title="Kunjungi Situs Resmi"
						aria-label="Situs resmi radio"
					>
						<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
						</svg>
					</a>
				{/if}
			</div>
		</div>

		<!-- Collapsible Live Transparency Slider -->
		{#if showTransparencySlider}
			<div class="mb-4 rounded-2xl bg-black/40 border border-white/15 px-3.5 py-2.5">
				<div class="flex items-center justify-between text-[11px] mb-1.5">
					<span class="font-bold text-white/90">Transparansi Player</span>
					<div class="flex items-center gap-2">
						<span class="font-bold text-emerald-300">{Math.round(bgStore.playerTransparency * 100)}%</span>
						<button
							type="button"
							onclick={() => (bgStore.modalOpen = true)}
							class="text-[10px] font-semibold text-white/80 hover:text-white underline cursor-pointer"
						>
							Tema Latar
						</button>
					</div>
				</div>
				<input
					type="range"
					min="0"
					max="0.95"
					step="0.05"
					value={bgStore.playerTransparency}
					oninput={(e) =>
						bgStore.setPlayerTransparency(parseFloat((e.currentTarget as HTMLInputElement).value))}
					class="w-full accent-[#52B788] cursor-pointer"
					aria-label="Transparansi Player"
				/>
				<div class="flex justify-between text-[10px] text-white/60 mt-0.5">
					<span>Pekat</span>
					<span>Transparan Bening</span>
				</div>
			</div>
		{/if}

		<!-- Center Station Emblem & Details -->
		<div class="flex flex-col items-center text-center">
			<div class="relative mb-4 flex items-center justify-center">
				{#if player.isPlaying}
					<span class="absolute -inset-2.5 rounded-3xl bg-[#52B788]/25 blur-xl animate-pulse"></span>
				{/if}
				<div
					class="relative {isMobileMain ? 'w-24 h-24 sm:w-28 sm:h-28' : 'w-32 h-32'} rounded-3xl bg-black/30 border border-white/20 flex flex-col items-center justify-center shadow-inner backdrop-blur-xs"
				>
					{#if player.isLoading}
						<span class="absolute inset-1.5 rounded-2xl border-2 border-[#52B788]/70 border-t-transparent animate-spin"></span>
					{/if}
					<img
						src="/icons/icon.svg"
						alt="Radio Salaf"
						class="{isMobileMain ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-18 h-18'} rounded-2xl shadow-lg {player.isPlaying ? 'scale-105' : 'opacity-95'} transition-transform duration-500"
					/>
				</div>
			</div>

			<h2 class="text-xl sm:text-2xl font-extrabold text-white leading-snug drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
				{player.currentStation?.name ?? 'Pilih Stasiun Radio'}
			</h2>
			<p class="text-xs sm:text-sm text-emerald-100/90 font-medium mt-1 drop-shadow-[0_1px_5px_rgba(0,0,0,0.75)]">
				{[player.currentStation?.city, player.currentStation?.frequencyLabel].filter(Boolean).join(' • ') ||
					'Ketuk tombol putar untuk mendengarkan siaran'}
			</p>

			{#if player.currentStation?.tags}
				<div class="flex flex-wrap items-center justify-center gap-1.5 mt-2.5 max-w-xs">
					{#each player.currentStation.tags.split(',').slice(0, 3) as rawTag}
						{#if rawTag.trim()}
							<span class="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-black/30 border border-white/15 text-white/90">
								#{rawTag.trim()}
							</span>
						{/if}
					{/each}
				</div>
			{/if}

			{#if player.errorMessage}
				<p class="mt-3 text-xs text-rose-200 bg-rose-950/65 border border-rose-400/35 px-3 py-1.5 rounded-xl">
					{player.errorMessage}
				</p>
			{/if}

			<!-- Audio-Reactive Wave Equalizer -->
			<AudioWaveEqualizer bars={28} height={isMobileMain ? 36 : 38} />

			<!-- Transport Controls -->
			<div class="flex items-center justify-center gap-6 {player.hasSound ? 'mt-2' : 'mt-5'} mb-4 transition-all">
				<button
					type="button"
					onclick={() => player.prevStation()}
					class="w-11 h-11 rounded-full bg-black/35 hover:bg-black/50 border border-white/18 flex items-center justify-center text-white active:scale-95 transition cursor-pointer shadow-md"
					aria-label="Stasiun sebelumnya"
				>
					<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
						<path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
					</svg>
				</button>

				<button
					type="button"
					onclick={() => player.togglePlay()}
					class="w-16 h-16 rounded-full bg-gradient-to-tr from-[#2D8A60] to-[#52B788] text-white flex items-center justify-center shadow-xl shadow-emerald-900/50 ring-4 ring-white/15 hover:brightness-110 active:scale-95 transition cursor-pointer"
					aria-label={player.isPlaying ? 'Jeda' : 'Putar'}
				>
					{#if player.isLoading}
						<svg class="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
							<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"></circle>
							<path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
						</svg>
					{:else if player.isPlaying}
						<svg class="w-7 h-7" fill="currentColor" viewBox="0 0 24 24">
							<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
						</svg>
					{:else}
						<svg class="w-7 h-7 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
							<path d="M8 5v14l11-7z" />
						</svg>
					{/if}
				</button>

				<button
					type="button"
					onclick={() => player.nextStation()}
					class="w-11 h-11 rounded-full bg-black/35 hover:bg-black/50 border border-white/18 flex items-center justify-center text-white active:scale-95 transition cursor-pointer shadow-md"
					aria-label="Stasiun berikutnya"
				>
					<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
						<path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
					</svg>
				</button>
			</div>

			<!-- Volume Slider -->
			<div class="w-full flex items-center gap-2.5 bg-black/30 rounded-2xl px-3.5 py-2 border border-white/15">
				<button
					type="button"
					onclick={() => player.toggleMute()}
					class="text-white/80 hover:text-white cursor-pointer"
					aria-label={player.muted ? 'Nyalakan suara' : 'Bisukan suara'}
				>
					{#if player.muted || player.volume === 0}
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
						</svg>
					{:else}
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 0 1 0 12.728M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
						</svg>
					{/if}
				</button>
				<input
					type="range"
					min="0"
					max="1"
					step="0.02"
					value={player.muted ? 0 : player.volume}
					oninput={(e) => player.setVolume(parseFloat((e.currentTarget as HTMLInputElement).value))}
					class="w-full accent-[#52B788] cursor-pointer"
					aria-label="Volume"
				/>
			</div>
		</div>
	</div>
{/snippet}

<div class="public-theme relative h-[100dvh] lg:h-auto lg:min-h-screen overflow-hidden lg:overflow-visible flex flex-col selection:bg-[#52B788]/30 selection:text-white">
	<!-- Fixed Full-Screen Bright Daytime Scenic Background with Animated Clouds & Birds -->
	<ScenicBackground />

	<!-- Top App Bar -->
	<header class="sticky top-0 z-40 pt-safe backdrop-blur-md bg-[#06130f]/40 border-b border-white/[0.12]">
		<div class="max-w-lg lg:max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-3 relative">
			<a href="/" class="flex items-center gap-2.5 min-w-0">
				<img
					src="/icons/icon.svg"
					alt="Radio Sunnah Salafy"
					class="w-9 h-9 rounded-xl shadow-md shadow-black/40 shrink-0"
				/>
				<div class="min-w-0">
					<h1 class="text-[15px] font-extrabold tracking-tight text-white leading-tight drop-shadow">
						Radio Sunnah Salafy
					</h1>
					<p class="text-[11px] text-emerald-200/90 font-medium leading-tight drop-shadow">
						{(data.stations ?? []).length} Stasiun Dakwah
					</p>
				</div>
			</a>

			<!-- Desktop / Tablet Inline Actions (sm and up) -->
			<div class="hidden sm:flex items-center gap-2 shrink-0">
				{#if installPromptEvent}
					<button
						type="button"
						onclick={triggerInstallPwa}
						class="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-[#52B788] text-[#06130d] hover:brightness-110 shadow-md shadow-emerald-500/20 transition cursor-pointer"
					>
						<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
						</svg>
						<span>Install</span>
					</button>
				{/if}

				<button
					type="button"
					onclick={() => (extensionModalOpen = true)}
					class="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/30 hover:bg-black/45 border border-white/15 text-xs font-semibold text-white transition cursor-pointer"
					title="Pasang Ekstensi Chrome untuk Laptop"
				>
					<svg class="w-3.5 h-3.5 text-[#52B788]" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M14.25 6.087c0-.355.186-.676.401-.959.221-.29.349-.634.349-1.003 0-1.036-1.007-1.875-2.25-1.875s-2.25.84-2.25 1.875c0 .369.128.713.349 1.003.215.283.401.604.401.959v0a.64.64 0 0 1-.657.643 48.39 48.39 0 0 1-4.163-.3c.186 1.613.293 3.25.315 4.907a.656.656 0 0 1-.658.663v0c-.355 0-.676-.186-.959-.401a1.647 1.647 0 0 0-1.003-.349c-1.036 0-1.875 1.007-1.875 2.25s.84 2.25 1.875 2.25c.369 0 .713-.128 1.003-.349.283-.215.604-.401.959-.401v0c.31 0 .555.26.532.57a48.039 48.039 0 0 1-.642 5.056c1.518.19 3.058.309 4.616.354a.64.64 0 0 0 .657-.643v0c0-.355-.186-.676-.401-.959a1.647 1.647 0 0 1-.349-1.003c0-1.035 1.008-1.875 2.25-1.875 1.243 0 2.25.84 2.25 1.875 0 .369-.128.713-.349 1.003-.215.283-.4.604-.4.959v0c0 .333.277.599.61.58a48.1 48.1 0 0 0 5.427-.63 48.05 48.05 0 0 0 .582-4.717.532.532 0 0 0-.533-.57v0c-.355 0-.676.186-.959.401-.29.221-.634.349-1.003.349-1.035 0-1.875-1.007-1.875-2.25s.84-2.25 1.875-2.25c.37 0 .713.128 1.003.349.283.215.604.401.96.401v0a.656.656 0 0 0 .658-.663 48.422 48.422 0 0 0-.37-5.36c-1.886.342-3.81.574-5.766.689a.578.578 0 0 1-.61-.58v0Z" />
					</svg>
					<span>Chrome Extension</span>
				</button>

				<button
					type="button"
					onclick={() => (bgStore.modalOpen = true)}
					class="w-9 h-9 rounded-full bg-black/30 hover:bg-black/45 border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
					title="Tampilan & Transparansi"
					aria-label="Pengaturan Tampilan & Transparansi"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
					</svg>
				</button>

				<a
					href="/usulkan"
					class="flex items-center gap-1 px-3 py-1.5 rounded-full bg-black/30 hover:bg-black/45 border border-white/15 text-xs font-semibold text-white transition"
				>
					<svg class="w-3.5 h-3.5 text-[#52B788]" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
					</svg>
					<span>Usulkan</span>
				</a>
			</div>

			<!-- Mobile Quick Theme + Menu Triggers -->
			<div class="sm:hidden flex items-center gap-1.5 shrink-0">
				<button
					type="button"
					onclick={() => (extensionModalOpen = true)}
					class="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/30 hover:bg-black/45 border border-white/15 text-xs font-semibold text-white transition cursor-pointer"
					title="Pasang Ekstensi Chrome untuk Laptop"
				>
					<svg class="w-3.5 h-3.5 text-[#52B788]" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M14.25 6.087c0-.355.186-.676.401-.959.221-.29.349-.634.349-1.003 0-1.036-1.007-1.875-2.25-1.875s-2.25.84-2.25 1.875c0 .369.128.713.349 1.003.215.283.401.604.401.959v0a.64.64 0 0 1-.657.643 48.39 48.39 0 0 1-4.163-.3c.186 1.613.293 3.25.315 4.907a.656.656 0 0 1-.658.663v0c-.355 0-.676-.186-.959-.401a1.647 1.647 0 0 0-1.003-.349c-1.036 0-1.875 1.007-1.875 2.25s.84 2.25 1.875 2.25c.369 0 .713-.128 1.003-.349.283-.215.604-.401.959-.401v0c.31 0 .555.26.532.57a48.039 48.039 0 0 1-.642 5.056c1.518.19 3.058.309 4.616.354a.64.64 0 0 0 .657-.643v0c0-.355-.186-.676-.401-.959a1.647 1.647 0 0 1-.349-1.003c0-1.035 1.008-1.875 2.25-1.875 1.243 0 2.25.84 2.25 1.875 0 .369-.128.713-.349 1.003-.215.283-.4.604-.4.959v0c0 .333.277.599.61.58a48.1 48.1 0 0 0 5.427-.63 48.05 48.05 0 0 0 .582-4.717.532.532 0 0 0-.533-.57v0c-.355 0-.676.186-.959.401-.29.221-.634.349-1.003.349-1.035 0-1.875-1.007-1.875-2.25s.84-2.25 1.875-2.25c.37 0 .713.128 1.003.349.283.215.604.401.96.401v0a.656.656 0 0 0 .658-.663 48.422 48.422 0 0 0-.37-5.36c-1.886.342-3.81.574-5.766.689a.578.578 0 0 1-.61-.58v0Z" />
					</svg>
					<span>Chrome Extension</span>
				</button>

				<button
					type="button"
					onclick={() => (bgStore.modalOpen = true)}
					class="w-9 h-9 rounded-full bg-black/30 hover:bg-black/45 border border-white/15 flex items-center justify-center text-white transition cursor-pointer"
					aria-label="Pengaturan Background & Transparansi"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
					</svg>
				</button>

				<button
					type="button"
					onclick={() => (mobileMenuOpen = !mobileMenuOpen)}
					class="relative w-9 h-9 rounded-full border flex items-center justify-center transition cursor-pointer
						{mobileMenuOpen
							? 'bg-[#52B788] border-[#52B788] text-[#06130d]'
							: 'bg-black/30 hover:bg-black/45 border-white/15 text-white'}"
					aria-label="Menu aksi cepat"
					aria-expanded={mobileMenuOpen}
				>
					{#if mobileMenuOpen}
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
						</svg>
					{:else}
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" />
						</svg>
						{#if installPromptEvent}
							<span class="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-[#52B788] ring-2 ring-[#070d0b]"></span>
						{/if}
					{/if}
				</button>
			</div>
		</div>
	</header>

	<!-- Mobile Floating Menu Popover -->
	{#if mobileMenuOpen}
		<div class="fixed inset-0 z-[70] sm:hidden">
			<button
				type="button"
				transition:fade={{ duration: 150 }}
				onclick={() => (mobileMenuOpen = false)}
				class="fixed inset-0 bg-black/40 backdrop-blur-[2px] cursor-default"
				aria-label="Tutup menu"
			></button>

			<div
				transition:fly={{ y: -10, duration: 180 }}
				class="fixed right-4 top-[calc(3.8rem+env(safe-area-inset-top,0px))] w-56 rounded-2xl bg-[#0d1914]/96 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/80 p-2 flex flex-col gap-1 text-white"
			>
				{#if installPromptEvent}
					<button
						type="button"
						onclick={() => {
							mobileMenuOpen = false;
							triggerInstallPwa();
						}}
						class="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#2D8A60] to-[#52B788] text-white text-xs font-bold shadow-md shadow-emerald-500/20 transition cursor-pointer text-left"
					>
						<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
						</svg>
						<span>Install Aplikasi (PWA)</span>
					</button>
				{/if}

				<button
					type="button"
					onclick={() => {
						mobileMenuOpen = false;
						bgStore.modalOpen = true;
					}}
					class="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-white/10 active:bg-white/15 text-xs font-semibold text-white/90 transition cursor-pointer text-left"
				>
					<svg class="w-4 h-4 text-[#52B788] shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
					</svg>
					<span>Tema & Transparansi</span>
				</button>

				<a
					href="/usulkan"
					onclick={() => (mobileMenuOpen = false)}
					class="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-white/10 active:bg-white/15 text-xs font-semibold text-white/90 transition"
				>
					<svg class="w-4 h-4 text-[#52B788] shrink-0" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
					</svg>
					<span>Usulkan Radio Baru</span>
				</a>

				<div class="border-t border-white/10 my-0.5"></div>

				<a
					href="/admin"
					onclick={() => (mobileMenuOpen = false)}
					class="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl hover:bg-white/10 text-[11px] font-medium text-white/55 hover:text-white/85 transition"
				>
					<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0V10.5m-2.25 13.5h13.5c.621 0 1.125-.504 1.125-1.125V11.25c0-.621-.504-1.125-1.125-1.125H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125Z" />
					</svg>
					<span>Portal Admin</span>
				</a>
			</div>
		</div>
	{/if}

	<!-- =========================================================================
	     MOBILE / TABLET MAIN STAGE (< lg): Primary Transparent Player + Swipe-Up
	     ========================================================================= -->
	<main
		ontouchstart={handleMainTouchStart}
		ontouchend={handleMainTouchEnd}
		class="relative z-10 flex-1 flex flex-col justify-end lg:hidden max-w-lg w-full mx-auto px-4 pb-safe pt-3 overflow-y-auto no-scrollbar"
	>
		<!-- Flexible upper sky window so user enjoys the sunny mosque sky, drifting clouds & birds -->
		<div class="flex-1 min-h-[18px]"></div>

		<!-- Primary Adjustable-Transparency Mobile Player -->
		<div class="w-full">
			{@render playerCard(true)}
		</div>

		<!-- Swipe-Up Hint & Floating Station List Button -->
		<div class="mt-3.5 pb-1 flex flex-col items-center gap-1.5">
			<button
				type="button"
				onclick={() => (stationDrawerOpen = true)}
				class="group flex items-center gap-2.5 px-5 py-3 rounded-full bg-[#091712]/82 hover:bg-[#091712]/95 backdrop-blur-xl border border-white/20 shadow-xl shadow-black/50 text-white active:scale-95 transition cursor-pointer"
				aria-label="Buka daftar stasiun radio"
			>
				<span class="w-6 h-6 rounded-full bg-[#52B788]/25 text-[#52B788] flex items-center justify-center">
					<svg class="w-3.5 h-3.5 animate-bounce" fill="none" stroke="currentColor" stroke-width="2.8" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="m4.5 15.75 7.5-7.5 7.5 7.5" />
					</svg>
				</span>
				<span class="text-xs font-extrabold tracking-wide">
					Daftar Stasiun ({(data.stations ?? []).length} Radio)
				</span>
				<svg class="w-4 h-4 text-white/65" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
				</svg>
			</button>
			<span class="text-[10px] font-semibold text-white/70 drop-shadow">
				Usap layar dari bawah ke atas atau ketuk tombol
			</span>
		</div>
	</main>

	<!-- =========================================================================
	     MOBILE SWIPE-UP BOTTOM SHEET DRAWER: Station Directory
	     ========================================================================= -->
	{#if stationDrawerOpen}
		<div class="fixed inset-0 z-[75] lg:hidden flex flex-col justify-end" role="dialog" aria-modal="true" aria-label="Daftar Stasiun Radio">
			<!-- Dimmed Backdrop -->
			<button
				type="button"
				transition:fade={{ duration: 200 }}
				onclick={() => (stationDrawerOpen = false)}
				class="fixed inset-0 bg-black/55 backdrop-blur-[3px] cursor-default"
				aria-label="Tutup daftar stasiun"
			></button>

			<!-- Draggable Bottom Sheet -->
			<div
				transition:fly={{ y: 520, duration: 280, easing: cubicOut }}
				style="transform: translate3d(0, {drawerDragY}px, 0); transition: {isDraggingDrawer ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'};"
				class="relative z-10 max-w-lg w-full mx-auto h-[84dvh] rounded-t-3xl bg-[#091511]/92 backdrop-blur-2xl border-t border-x border-white/18 shadow-2xl flex flex-col overflow-hidden"
			>
				<!-- Drag Handle & Drawer Header -->
				<div
					role="presentation"
					ontouchstart={(e) => handleDrawerTouchStart(e, true)}
					ontouchmove={handleDrawerTouchMove}
					ontouchend={handleDrawerTouchEnd}
					class="px-5 pt-3 pb-3 border-b border-white/10 shrink-0 select-none cursor-grab active:cursor-grabbing"
				>
					<div class="w-11 h-1.5 rounded-full bg-white/25 mx-auto mb-3"></div>
					<div class="flex items-center justify-between gap-3">
						<div>
							<h2 class="text-base font-extrabold text-white leading-tight">Pilih Stasiun Radio</h2>
							<p class="text-[11px] text-emerald-300/80">
								Ketuk stasiun untuk langsung memutar • Tarik ke bawah untuk tutup
							</p>
						</div>
						<button
							type="button"
							onclick={() => (stationDrawerOpen = false)}
							class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white/80 hover:text-white transition cursor-pointer shrink-0"
							aria-label="Tutup daftar stasiun"
						>
							<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
								<path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
							</svg>
						</button>
					</div>
				</div>

				<!-- Scrollable Station Browser Content -->
				<div
					bind:this={drawerScrollEl}
					role="region"
					aria-label="Daftar pilihan stasiun radio"
					ontouchstart={(e) => handleDrawerTouchStart(e, false)}
					ontouchmove={handleDrawerTouchMove}
					ontouchend={handleDrawerTouchEnd}
					class="flex-1 overflow-y-auto px-4 pt-3.5 pb-safe"
				>
					{@render stationBrowser(true)}
				</div>
			</div>
		</div>
	{/if}

	<!-- =========================================================================
	     DESKTOP STUDIO LAYOUT (lg and up): 2-Column Sticky Player + Station List
	     ========================================================================= -->
	<main class="hidden lg:block relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 pt-5 pb-10">
		<div class="grid grid-cols-12 gap-7 items-start">
			<!-- Left 5 Cols: Sticky Adjustable-Transparency Player -->
			<aside class="col-span-5 sticky top-20">
				{@render playerCard(false)}
			</aside>

			<!-- Right 7 Cols: Search, Chips & Station Directory -->
			<section class="col-span-7">
				{@render stationBrowser(false)}

				<footer class="mt-8 pt-4 border-t border-white/15 flex items-center justify-between text-[11px] text-white/65 drop-shadow">
					<span>&copy; {new Date().getFullYear()} Radio Sunnah Salafy</span>
					<div class="flex items-center gap-4">
						<button
							type="button"
							onclick={() => (extensionModalOpen = true)}
							class="hover:text-white transition cursor-pointer"
						>
							Chrome Extension
						</button>
						<button
							type="button"
							onclick={() => (bgStore.modalOpen = true)}
							class="hover:text-white transition cursor-pointer"
						>
							Tema & Transparansi
						</button>
						<a href="/usulkan" class="hover:text-white transition">Usulkan Radio</a>
						<a href="/admin" class="hover:text-white transition">Admin</a>
					</div>
				</footer>
			</section>
		</div>
	</main>

	<BackgroundSettingsModal />
	<ChromeExtensionModal bind:open={extensionModalOpen} />
</div>

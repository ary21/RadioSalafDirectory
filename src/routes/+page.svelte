<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fly, fade } from 'svelte/transition';
	import { player, type StationItem } from '$lib/stores/player.svelte';
	import { bgStore } from '$lib/stores/background.svelte';
	import BackgroundSettingsModal from '$lib/components/BackgroundSettingsModal.svelte';
	import NowPlayingSheet from '$lib/components/NowPlayingSheet.svelte';
	import AudioWaveEqualizer from '$lib/components/AudioWaveEqualizer.svelte';
	import MobileFloatingPlayer from '$lib/components/MobileFloatingPlayer.svelte';

	let { data }: { data: { stations: StationItem[]; filters: { q: string; city: string; tag: string } } } = $props();

	let searchQuery = $state('');
	let selectedChip = $state('Semua');
	let installPromptEvent = $state<any>(null);
	let mobileMenuOpen = $state(false);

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
</script>

<svelte:head>
	<title>Radio Sunnah Salafy — Streaming Kajian & Murottal</title>
</svelte:head>

<div class="public-theme relative min-h-screen flex flex-col selection:bg-[#52B788]/30 selection:text-white">
	<!-- Fixed Full-Screen Scenic Background -->
	<div class="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#070d0b]">
		<img
			src={bgStore.activeUrl}
			alt=""
			class="w-full h-full object-cover object-center transition-opacity duration-700"
		/>
		<!-- Customizable dark overlay for crisp legibility -->
		<div
			class="absolute inset-0 transition-colors duration-300"
			style="background: linear-gradient(180deg, rgba(7, 13, 11, {Math.max(0.45, bgStore.dim - 0.12)}) 0%, rgba(7, 13, 11, {bgStore.dim}) 48%, rgba(7, 13, 11, {Math.min(0.95, bgStore.dim + 0.18)}) 100%);"
		></div>
	</div>

	<!-- Top App Bar -->
	<header class="sticky top-0 z-50 pt-safe backdrop-blur-md bg-[#070d0b]/60 border-b border-white/[0.08]">
		<div class="max-w-lg lg:max-w-5xl mx-auto px-4 h-15 flex items-center justify-between gap-3 relative">
			<a href="/" class="flex items-center gap-2.5 min-w-0">
				<img
					src="/icons/icon.svg"
					alt="Radio Sunnah Salafy"
					class="w-9 h-9 rounded-xl shadow-md shadow-black/40 shrink-0"
				/>
				<div class="min-w-0">
					<h1 class="text-[16px] sm:text-[15px] font-extrabold tracking-tight text-white leading-tight">
						Radio Sunnah Salafy
					</h1>
					<p class="text-[11px] text-emerald-300/80 font-medium leading-tight">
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

				<!-- Background Switcher Button -->
				<button
					type="button"
					onclick={() => (bgStore.modalOpen = true)}
					class="w-9 h-9 rounded-full bg-white/10 hover:bg-white/18 border border-white/10 flex items-center justify-center text-white/90 transition cursor-pointer"
					title="Ganti Background"
					aria-label="Pengaturan Background"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
					</svg>
				</button>

				<!-- Usulkan Radio Link -->
				<a
					href="/usulkan"
					class="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/10 text-xs font-semibold text-white transition"
				>
					<svg class="w-3.5 h-3.5 text-[#52B788]" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
					</svg>
					<span>Usulkan</span>
				</a>
			</div>

			<!-- Mobile Single Expand Trigger (keeps full brand name uncut!) -->
			<div class="sm:hidden shrink-0">
				<button
					type="button"
					onclick={() => (mobileMenuOpen = !mobileMenuOpen)}
					class="relative w-10 h-10 rounded-full border flex items-center justify-center transition cursor-pointer
						{mobileMenuOpen
							? 'bg-[#52B788] border-[#52B788] text-[#06130d]'
							: 'bg-white/10 hover:bg-white/18 border-white/12 text-white'}"
					aria-label="Menu aksi cepat"
					aria-expanded={mobileMenuOpen}
				>
					{#if mobileMenuOpen}
						<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
						</svg>
					{:else}
						<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" />
						</svg>
						{#if installPromptEvent}
							<span class="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#52B788] ring-2 ring-[#070d0b]"></span>
						{/if}
					{/if}
				</button>
			</div>
		</div>
	</header>

	<!-- Mobile Floating Expandable Action Popover -->
	{#if mobileMenuOpen}
		<div class="fixed inset-0 z-[70] sm:hidden">
			<button
				type="button"
				transition:fade={{ duration: 150 }}
				onclick={() => (mobileMenuOpen = false)}
				class="fixed inset-0 bg-black/45 backdrop-blur-[2px] cursor-default"
				aria-label="Tutup menu"
			></button>

			<div
				transition:fly={{ y: -10, duration: 180 }}
				class="fixed right-4 top-[calc(3.9rem+env(safe-area-inset-top,0px))] w-56 rounded-2xl bg-[#0d1914]/96 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/80 p-2 flex flex-col gap-1 text-white"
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
					<span>Ganti Background</span>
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

	<!-- Main Content -->
	<main
		class="relative z-10 flex-1 w-full max-w-lg lg:max-w-5xl mx-auto px-4 pt-4 {player.currentStation ? 'pb-player-safe lg:pb-10' : 'pb-10'}"
	>
		<div class="lg:grid lg:grid-cols-12 lg:gap-7 lg:items-start">
			<!-- Desktop Sticky Now Playing Studio Panel -->
			<aside class="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
				<div class="rounded-3xl bg-[#0b1511]/80 backdrop-blur-xl border border-white/12 p-6 shadow-2xl">
					<div class="flex items-center justify-between mb-5">
						<span class="text-[11px] font-bold uppercase tracking-widest flex items-center gap-2 {player.status === 'error' ? 'text-rose-300' : 'text-emerald-300/90'}">
							{#if player.status === 'playing'}
								<span class="relative flex h-2.5 w-2.5">
									<span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#52B788] opacity-75"></span>
									<span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#52B788]"></span>
								</span>
								Sedang Diputar
							{:else if player.status === 'loading'}
								<span class="w-2.5 h-2.5 rounded-full border-2 border-[#52B788] border-t-transparent animate-spin"></span>
								Menghubungkan...
							{:else if player.status === 'paused'}
								<span class="inline-flex h-2 w-2 rounded-full bg-amber-400/80"></span>
								Siaran Dihentikan
							{:else if player.status === 'error'}
								<span class="inline-flex h-2 w-2 rounded-full bg-rose-400"></span>
								Gangguan Stream
							{:else}
								Siap Diputar
							{/if}
						</span>
						{#if player.currentStation?.frequencyLabel}
							<span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/10 text-white/80">
								{player.currentStation.frequencyLabel}
							</span>
						{/if}
					</div>

					<div class="flex flex-col items-center text-center">
						<div class="relative w-38 h-38 rounded-3xl bg-gradient-to-br from-emerald-900/50 to-black/70 border border-white/12 flex flex-col items-center justify-center mb-5 shadow-inner">
							{#if player.isLoading}
								<span class="absolute inset-2 rounded-2xl border-2 border-[#52B788]/50 border-t-transparent animate-spin"></span>
							{/if}
							<img src="/icons/icon.svg" alt="Radio Salaf" class="w-20 h-20 rounded-2xl shadow-lg" />
						</div>

						<h2 class="text-xl font-bold text-white leading-snug">
							{player.currentStation?.name ?? 'Pilih Stasiun Radio'}
						</h2>
						<p class="text-xs text-white/65 mt-1">
							{[player.currentStation?.city, player.currentStation?.frequencyLabel].filter(Boolean).join(' • ') || 'Klik tombol putar pada daftar radio'}
						</p>

						{#if player.errorMessage}
							<p class="mt-3 text-xs text-rose-300 bg-rose-500/15 border border-rose-400/20 px-3 py-1.5 rounded-xl">
								{player.errorMessage}
							</p>
						{/if}

						<!-- Audio-Reactive Wave Equalizer (appears right above Play button once sound flows) -->
						<AudioWaveEqualizer bars={28} height={38} />

						<!-- Transport Controls -->
						<div class="flex items-center justify-center gap-5 {player.hasSound ? 'mt-2' : 'mt-6'} mb-5 transition-all">
							<button
								type="button"
								onclick={() => player.prevStation()}
								class="w-10 h-10 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white transition cursor-pointer"
								aria-label="Sebelumnya"
							>
								<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
									<path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
								</svg>
							</button>

							<button
								type="button"
								onclick={() => player.togglePlay()}
								class="w-14 h-14 rounded-full bg-gradient-to-tr from-[#2D8A60] to-[#52B788] text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 hover:brightness-110 active:scale-95 transition cursor-pointer"
								aria-label={player.isPlaying ? 'Jeda' : 'Putar'}
							>
								{#if player.isLoading}
									<svg class="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
										<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"></circle>
										<path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
									</svg>
								{:else if player.isPlaying}
									<svg class="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
										<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
									</svg>
								{:else}
									<svg class="w-6 h-6 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
										<path d="M8 5v14l11-7z" />
									</svg>
								{/if}
							</button>

							<button
								type="button"
								onclick={() => player.nextStation()}
								class="w-10 h-10 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white transition cursor-pointer"
								aria-label="Berikutnya"
							>
								<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
									<path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
								</svg>
							</button>
						</div>

						<!-- Volume -->
						<div class="w-full flex items-center gap-2.5 bg-white/[0.05] rounded-xl px-3.5 py-2 border border-white/8">
							<button
								type="button"
								onclick={() => player.toggleMute()}
								class="text-white/65 hover:text-white cursor-pointer"
								aria-label="Mute"
							>
								<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 0 1 0 12.728M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
								</svg>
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

						{#if player.currentStation?.websiteUrl}
							<a
								href={player.currentStation.websiteUrl}
								target="_blank"
								rel="noopener noreferrer"
								class="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-emerald-200 transition"
							>
								<span>Kunjungi Situs Resmi</span>
								<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
									<path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
								</svg>
							</a>
						{/if}
					</div>
				</div>
			</aside>

			<!-- Search, Filter Chips & Station List -->
			<section class="lg:col-span-7">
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
						class="w-full pl-11 pr-10 py-3 rounded-2xl bg-[#0b1511]/75 backdrop-blur-xl border border-white/14 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#52B788] focus:ring-2 focus:ring-[#52B788]/25 transition"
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
										: 'bg-[#0b1511]/70 hover:bg-white/14 text-white/75 border border-white/10 backdrop-blur-md'}"
							>
								{chip}
							</button>
						{/each}
					</div>
				{/if}

				<!-- Section Label -->
				<div class="flex items-center justify-between px-1 mb-2.5">
					<h2 class="text-xs font-bold uppercase tracking-wider text-white/70">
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

				<!-- Clean Mobile-First Station List -->
				{#if filteredStations.length > 0}
					<div class="space-y-2.5">
						{#each filteredStations as s (s.id)}
							{@const isCurrent = player.currentStation?.id === s.id}
							{@const isActive = isCurrent && (player.isPlaying || player.isLoading)}
							<div
								class="group flex items-center gap-3.5 p-3 rounded-2xl backdrop-blur-xl transition-all duration-200 border
									{isActive
										? 'bg-emerald-950/65 border-[#52B788]/60 shadow-lg shadow-emerald-950/40'
										: isCurrent
											? 'bg-[#0b1511]/85 border-white/22'
											: 'bg-[#0b1511]/70 hover:bg-[#0b1511]/85 border-white/10'}"
							>
								<!-- Station Avatar / Equalizer -->
								<button
									type="button"
									disabled={!s.streamUrl}
									onclick={() => s.streamUrl && player.togglePlay(s)}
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

								<!-- Station Details (tap anywhere here also plays) -->
								<button
									type="button"
									disabled={!s.streamUrl}
									onclick={() => s.streamUrl && player.togglePlay(s)}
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

									<div class="flex items-center gap-1.5 text-xs text-white/60 truncate mt-0.5">
										{#if s.city}
											<span>{s.city}</span>
										{/if}
										{#if s.city && s.frequencyLabel}
											<span>•</span>
										{/if}
										{#if s.frequencyLabel}
											<span class="text-emerald-300/85 font-medium">{s.frequencyLabel}</span>
										{/if}
										{#if !s.city && !s.frequencyLabel}
											<span>Streaming Online</span>
										{/if}
									</div>

									{#if s.tags}
										<div class="flex items-center gap-1 mt-1.5 overflow-hidden">
											{#each s.tags.split(',').slice(0, 3) as rawTag}
												{#if rawTag.trim()}
													<span class="text-[10px] px-2 py-0.5 rounded-md bg-white/[0.07] text-white/65 truncate">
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
											class="w-8 h-8 rounded-full hover:bg-white/12 flex items-center justify-center text-white/45 hover:text-white/85 transition"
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
											onclick={() => player.togglePlay(s)}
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
										<span class="text-[11px] text-white/35 px-2 italic">Offline</span>
									{/if}
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<div class="rounded-3xl bg-[#0b1511]/75 backdrop-blur-xl border border-white/12 p-8 text-center">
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

				<!-- Subtle Footer -->
				<footer class="mt-8 pt-4 border-t border-white/10 flex items-center justify-between text-[11px] text-white/45">
					<span>&copy; {new Date().getFullYear()} Radio Salaf</span>
					<div class="flex items-center gap-4">
						<button
							type="button"
							onclick={() => (bgStore.modalOpen = true)}
							class="hover:text-white/80 transition cursor-pointer"
						>
							Background
						</button>
						<a href="/usulkan" class="hover:text-white/80 transition">Usulkan Radio</a>
						<a href="/admin" class="hover:text-white/80 transition">Admin</a>
					</div>
				</footer>
			</section>
		</div>
	</main>

	<!-- Draggable Mobile Floating Player -->
	<MobileFloatingPlayer />

	<NowPlayingSheet />
	<BackgroundSettingsModal />
</div>

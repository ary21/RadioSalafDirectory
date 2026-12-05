<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { enhance } from '$app/forms';
	import { onDestroy } from 'svelte';

	let { data }: { data: any } = $props();

	let stats = $derived(data.analytics);
	let f = $derived(stats.filters);
	let kpis = $derived(stats.kpis);
	let live = $derived(stats.live);

	let customFrom = $state('');
	let customTo = $state('');
	let chartMetric = $state<'visits' | 'uniqueVisitors' | 'plays' | 'listenMinutes'>('visits');
	let refreshing = $state(false);
	let autoRefresh = $state(false);
	let confirmClearModal = $state(false);
	let clearMode = $state<'older_90d' | 'all'>('older_90d');

	let autoRefreshTimer: ReturnType<typeof setInterval> | null = null;

	$effect(() => {
		customFrom = f.effectiveFrom || '';
		customTo = f.effectiveTo || '';
	});

	$effect(() => {
		if (autoRefreshTimer) {
			clearInterval(autoRefreshTimer);
			autoRefreshTimer = null;
		}
		if (autoRefresh) {
			autoRefreshTimer = setInterval(() => {
				invalidateAll();
			}, 20000);
		}
	});

	onDestroy(() => {
		if (autoRefreshTimer) clearInterval(autoRefreshTimer);
	});

	function buildUrl(overrides: Record<string, string | number | null | undefined>): string {
		const params = new URLSearchParams();
		const merged: Record<string, string> = {
			range: f.range || '7d',
			from: f.range === 'custom' ? f.from || customFrom : '',
			to: f.range === 'custom' ? f.to || customTo : '',
			station: f.stationId || 'all',
			country: f.country || 'all',
			city: f.city || 'all',
			device: f.device || 'all',
			page: String(f.page || 1)
		};

		for (const [k, v] of Object.entries(overrides)) {
			if (v === null || v === undefined || v === '') {
				delete merged[k];
			} else {
				merged[k] = String(v);
			}
		}

		// Reset pagination to page 1 whenever filters change (unless page explicitly set)
		if (!('page' in overrides)) {
			merged.page = '1';
		}

		if (merged.range !== 'custom') {
			delete merged.from;
			delete merged.to;
		}

		for (const [k, v] of Object.entries(merged)) {
			if (!v) continue;
			if (k === 'range' && v === '7d') continue;
			if ((k === 'station' || k === 'country' || k === 'city' || k === 'device') && v === 'all') continue;
			if (k === 'page' && v === '1') continue;
			params.set(k, v);
		}

		const qs = params.toString();
		return qs ? `/admin/analytics?${qs}` : '/admin/analytics';
	}

	async function applyFilter(overrides: Record<string, string | number | null | undefined>) {
		await goto(buildUrl(overrides), { keepFocus: true, noScroll: true });
	}

	async function applyCustomDates(e: Event) {
		e.preventDefault();
		if (!customFrom) return;
		await applyFilter({ range: 'custom', from: customFrom, to: customTo || customFrom });
	}

	async function manualRefresh() {
		refreshing = true;
		try {
			await invalidateAll();
		} finally {
			setTimeout(() => {
				refreshing = false;
			}, 300);
		}
	}

	function formatDuration(sec: number): string {
		const s = Math.max(0, Math.round(sec || 0));
		if (s < 60) return `${s} dtk`;
		const hours = Math.floor(s / 3600);
		const mins = Math.floor((s % 3600) / 60);
		const remSec = s % 60;
		if (hours > 0) {
			return mins > 0 ? `${hours}j ${mins}m` : `${hours} jam`;
		}
		return remSec > 0 ? `${mins}m ${remSec}d` : `${mins} mnt`;
	}

	function countryFlag(code?: string | null): string {
		if (!code || !/^[A-Za-z]{2}$/.test(code)) return '🌐';
		const upper = code.toUpperCase();
		return String.fromCodePoint(
			0x1f1e6 + upper.charCodeAt(0) - 65,
			0x1f1e6 + upper.charCodeAt(1) - 65
		);
	}

	function formatDateTime(iso: string): string {
		try {
			const d = new Date(iso);
			return new Intl.DateTimeFormat('id-ID', {
				day: '2-digit',
				month: 'short',
				hour: '2-digit',
				minute: '2-digit',
				timeZone: 'Asia/Jakarta'
			}).format(d);
		} catch {
			return iso;
		}
	}

	function deviceLabel(type: string): string {
		if (type === 'mobile') return 'Mobile (HP)';
		if (type === 'tablet') return 'Tablet';
		return 'Desktop / PC';
	}

	let hasActiveFilters = $derived(
		f.range !== '7d' ||
			f.stationId !== 'all' ||
			f.country !== 'all' ||
			f.city !== 'all' ||
			f.device !== 'all'
	);

	let selectedStationLabel = $derived.by(() => {
		if (!f.stationId || f.stationId === 'all') return '';
		if (f.stationId === 'played_any') return 'Hanya yang Memutar Radio';
		if (f.stationId.startsWith('name:')) return f.stationId.slice(5);
		const found = stats.options.stations.find((s: any) => s.id === f.stationId);
		return found ? found.name : f.stationId;
	});

	let maxTrendVal = $derived.by(() => {
		let max = 1;
		for (const item of stats.trend) {
			const val = Number(item[chartMetric] || 0);
			if (val > max) max = val;
		}
		return max;
	});

	let maxStationPlays = $derived.by(() => {
		if (!stats.topStations.length) return 1;
		return Math.max(1, stats.topStations[0].plays);
	});
</script>

<svelte:head>
	<title>Statistik & Analitik Pengunjung — Admin Radio Salaf Directory</title>
</svelte:head>

<div class="min-h-screen bg-slate-50 flex flex-col text-slate-900">
	<!-- Header -->
	<header class="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
		<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
			<div class="flex items-center gap-3 min-w-0">
				<a
					href="/admin"
					class="flex items-center gap-1.5 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-xl transition-all font-bold text-xs shrink-0"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
					</svg>
					<span>Stasiun</span>
				</a>
				<div class="min-w-0">
					<span class="text-sm font-extrabold tracking-tight text-slate-900 block truncate">
						Statistik & Analitik Pengunjung
					</span>
					<span class="text-xs block font-semibold text-slate-400 truncate">
						Pantau jumlah kunjungan, lokasi, durasi web, dan stasiun yang diputar
					</span>
				</div>
			</div>

			<div class="flex items-center gap-2 shrink-0">
				<!-- Live Online Pill -->
				<div
					class="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold
						{live.onlineVisitors > 0
							? 'bg-emerald-50 border-emerald-200 text-emerald-800'
							: 'bg-slate-100 border-slate-200 text-slate-500'}"
				>
					<span
						class="w-2 h-2 rounded-full {live.onlineVisitors > 0
							? 'bg-emerald-500 animate-ping'
							: 'bg-slate-400'}"
					></span>
					<span>
						{live.onlineVisitors} Online
						{#if live.activeListeners > 0}
							• {live.activeListeners} Mendengarkan
						{/if}
					</span>
				</div>

				<button
					type="button"
					onclick={() => (autoRefresh = !autoRefresh)}
					class="px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer
						{autoRefresh
							? 'bg-emerald-600 text-white border-emerald-600'
							: 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}"
					title="Perbarui otomatis setiap 20 detik"
				>
					{autoRefresh ? 'Live ON' : 'Auto'}
				</button>

				<button
					type="button"
					onclick={manualRefresh}
					class="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
					title="Muat ulang data terbaru"
				>
					<svg
						class="w-4 h-4 {refreshing ? 'animate-spin text-emerald-600' : ''}"
						fill="none"
						stroke="currentColor"
						stroke-width="2.3"
						viewBox="0 0 24 24"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"
						/>
					</svg>
					<span class="hidden sm:inline">Segarkan</span>
				</button>
			</div>
		</div>
	</header>

	<main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
		<!-- Mobile Live Banner -->
		<div
			class="md:hidden flex items-center justify-between px-4 py-2.5 rounded-xl border text-xs font-bold
				{live.onlineVisitors > 0
					? 'bg-emerald-50 border-emerald-200 text-emerald-800'
					: 'bg-white border-slate-200 text-slate-500'}"
		>
			<div class="flex items-center gap-2">
				<span
					class="w-2 h-2 rounded-full {live.onlineVisitors > 0 ? 'bg-emerald-500 animate-ping' : 'bg-slate-400'}"
				></span>
				<span>Pengunjung Aktif Saat Ini</span>
			</div>
			<span>
				{live.onlineVisitors} di Web • {live.activeListeners} Putar Radio
			</span>
		</div>

		<!-- Filter Bar -->
		<section class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<!-- Range Presets -->
				<div class="flex flex-wrap items-center gap-1.5">
					{#each [
						{ id: 'today', label: 'Hari Ini' },
						{ id: '7d', label: '7 Hari' },
						{ id: '30d', label: '30 Hari' },
						{ id: '90d', label: '90 Hari' },
						{ id: 'all', label: 'Semua Waktu' },
						{ id: 'custom', label: 'Pilih Tanggal' }
					] as preset}
						<button
							type="button"
							onclick={() => {
								if (preset.id === 'custom') {
									applyFilter({
										range: 'custom',
										from: customFrom || f.effectiveFrom,
										to: customTo || f.effectiveTo
									});
								} else {
									applyFilter({ range: preset.id });
								}
							}}
							class="px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer
								{f.range === preset.id
									? 'bg-emerald-600 text-white shadow-xs'
									: 'bg-slate-100 text-slate-600 hover:bg-slate-200'}"
						>
							{preset.label}
						</button>
					{/each}
				</div>

				{#if hasActiveFilters}
					<button
						type="button"
						onclick={() =>
							applyFilter({
								range: '7d',
								station: 'all',
								country: 'all',
								city: 'all',
								device: 'all'
							})}
						class="text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 rounded-xl transition cursor-pointer"
					>
						Reset Semua Filter
					</button>
				{/if}
			</div>

			{#if f.range === 'custom'}
				<form onsubmit={applyCustomDates} class="flex flex-wrap items-end gap-3 pt-1 border-t border-slate-100">
					<div class="flex flex-col gap-1">
						<label for="f-from" class="text-[11px] font-bold text-slate-500 uppercase">Dari Tanggal</label>
						<input
							id="f-from"
							type="date"
							bind:value={customFrom}
							required
							class="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
						/>
					</div>
					<div class="flex flex-col gap-1">
						<label for="f-to" class="text-[11px] font-bold text-slate-500 uppercase">Sampai Tanggal</label>
						<input
							id="f-to"
							type="date"
							bind:value={customTo}
							required
							class="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
						/>
					</div>
					<button
						type="submit"
						class="px-4 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition cursor-pointer h-[34px]"
					>
						Terapkan Tanggal
					</button>
				</form>
			{/if}

			<!-- Dimension Filters: Stasiun, Negara, Kota, Perangkat -->
			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
				<div class="flex flex-col gap-1">
					<label for="f-station" class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
						Filter Stasiun Radio
					</label>
					<select
						id="f-station"
						value={f.stationId}
						onchange={(e) => applyFilter({ station: (e.currentTarget as HTMLSelectElement).value })}
						class="w-full px-3 py-2 text-xs font-semibold bg-slate-50 text-slate-800 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
					>
						<option value="all">Semua Pengunjung (Tanpa Filter Radio)</option>
						<option value="played_any">Hanya yang Memutar Radio</option>
						{#each stats.options.stations as st}
							<option value={st.id}>
								{st.name}{st.city ? ` (${st.city})` : ''}
							</option>
						{/each}
					</select>
				</div>

				<div class="flex flex-col gap-1">
					<label for="f-country" class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
						Filter Negara
					</label>
					<select
						id="f-country"
						value={f.country}
						onchange={(e) =>
							applyFilter({
								country: (e.currentTarget as HTMLSelectElement).value,
								city: 'all'
							})}
						class="w-full px-3 py-2 text-xs font-semibold bg-slate-50 text-slate-800 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
					>
						<option value="all">Semua Negara</option>
						{#each stats.options.countries as c}
							<option value={c.name}>{countryFlag(c.code)} {c.name} ({c.count})</option>
						{/each}
					</select>
				</div>

				<div class="flex flex-col gap-1">
					<label for="f-city" class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
						Filter Kota / Wilayah
					</label>
					<select
						id="f-city"
						value={f.city}
						onchange={(e) => applyFilter({ city: (e.currentTarget as HTMLSelectElement).value })}
						class="w-full px-3 py-2 text-xs font-semibold bg-slate-50 text-slate-800 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
					>
						<option value="all">Semua Kota</option>
						{#each stats.options.cities as c}
							<option value={c.name}>{c.name} ({c.count})</option>
						{/each}
					</select>
				</div>

				<div class="flex flex-col gap-1">
					<label for="f-device" class="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
						Filter Perangkat
					</label>
					<select
						id="f-device"
						value={f.device}
						onchange={(e) => applyFilter({ device: (e.currentTarget as HTMLSelectElement).value })}
						class="w-full px-3 py-2 text-xs font-semibold bg-slate-50 text-slate-800 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
					>
						<option value="all">Semua Perangkat</option>
						<option value="mobile">Mobile (HP)</option>
						<option value="desktop">Desktop / PC</option>
						<option value="tablet">Tablet</option>
					</select>
				</div>
			</div>

			<!-- Active Filter Badges -->
			{#if f.stationId !== 'all' || f.country !== 'all' || f.city !== 'all' || f.device !== 'all'}
				<div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
					<span class="text-[11px] font-bold text-slate-400 uppercase">Filter Aktif:</span>
					{#if f.stationId !== 'all'}
						<button
							type="button"
							onclick={() => applyFilter({ station: 'all' })}
							class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer hover:bg-emerald-100"
						>
							<span>Radio: {selectedStationLabel}</span>
							<span>×</span>
						</button>
					{/if}
					{#if f.country !== 'all'}
						<button
							type="button"
							onclick={() => applyFilter({ country: 'all' })}
							class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold cursor-pointer hover:bg-blue-100"
						>
							<span>Negara: {f.country}</span>
							<span>×</span>
						</button>
					{/if}
					{#if f.city !== 'all'}
						<button
							type="button"
							onclick={() => applyFilter({ city: 'all' })}
							class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold cursor-pointer hover:bg-indigo-100"
						>
							<span>Kota: {f.city}</span>
							<span>×</span>
						</button>
					{/if}
					{#if f.device !== 'all'}
						<button
							type="button"
							onclick={() => applyFilter({ device: 'all' })}
							class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold cursor-pointer hover:bg-amber-100"
						>
							<span>Perangkat: {deviceLabel(f.device)}</span>
							<span>×</span>
						</button>
					{/if}
				</div>
			{/if}
		</section>

		<!-- 4 Main KPI Cards -->
		<section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
			<div class="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
				<div class="flex items-center justify-between">
					<span class="text-xs font-bold text-slate-400 uppercase tracking-wider">Pengunjung Unik</span>
					<span class="p-2 rounded-xl bg-emerald-50 text-emerald-600">
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
						</svg>
					</span>
				</div>
				<div class="text-3xl font-extrabold text-slate-900 mt-2">{kpis.uniqueVisitors.toLocaleString('id-ID')}</div>
				<div class="text-xs font-semibold text-slate-500 mt-1">
					Dari <strong class="text-slate-700">{kpis.totalVisits.toLocaleString('id-ID')}</strong> total sesi kunjungan
				</div>
			</div>

			<div class="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
				<div class="flex items-center justify-between">
					<span class="text-xs font-bold text-slate-400 uppercase tracking-wider">Rata-rata Lama di Web</span>
					<span class="p-2 rounded-xl bg-blue-50 text-blue-600">
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
						</svg>
					</span>
				</div>
				<div class="text-3xl font-extrabold text-blue-600 mt-2">{formatDuration(kpis.avgWebDurationSec)}</div>
				<div class="text-xs font-semibold text-slate-500 mt-1">
					Total waktu di web: <strong class="text-slate-700">{formatDuration(kpis.totalWebDurationSec)}</strong>
				</div>
			</div>

			<div class="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
				<div class="flex items-center justify-between">
					<span class="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Putar Stasiun</span>
					<span class="p-2 rounded-xl bg-teal-50 text-teal-600">
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
						</svg>
					</span>
				</div>
				<div class="text-3xl font-extrabold text-emerald-600 mt-2">{kpis.totalPlays.toLocaleString('id-ID')}</div>
				<div class="text-xs font-semibold text-slate-500 mt-1">
					<strong class="text-slate-700">{kpis.uniqueListeners.toLocaleString('id-ID')}</strong> pendengar ({kpis.playConversionPct}% sesi memutar)
				</div>
			</div>

			<div class="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
				<div class="flex items-center justify-between">
					<span class="text-xs font-bold text-slate-400 uppercase tracking-wider">Durasi Dengar Radio</span>
					<span class="p-2 rounded-xl bg-amber-50 text-amber-600">
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
						</svg>
					</span>
				</div>
				<div class="text-3xl font-extrabold text-amber-600 mt-2">{formatDuration(kpis.totalListenDurationSec)}</div>
				<div class="text-xs font-semibold text-slate-500 mt-1">
					Rata-rata <strong class="text-slate-700">{formatDuration(kpis.avgListenDurationSec)}</strong> per putar
				</div>
			</div>
		</section>

		<!-- Trend Chart -->
		<section class="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
			<div class="flex flex-wrap items-center justify-between gap-3 mb-5">
				<div>
					<h2 class="text-base font-extrabold text-slate-900">
						Grafik Tren {f.isSingleDay ? 'Per Jam (WIB)' : 'Harian'}
					</h2>
					<p class="text-xs text-slate-500">
						Perkembangan trafik pengunjung dan pemutaran stasiun pada periode terpilih
					</p>
				</div>

				<div class="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
					{#each [
						{ id: 'visits', label: 'Kunjungan' },
						{ id: 'uniqueVisitors', label: 'User Unik' },
						{ id: 'plays', label: 'Putar Radio' },
						{ id: 'listenMinutes', label: 'Menit Dengar' }
					] as tab}
						<button
							type="button"
							onclick={() => (chartMetric = tab.id as any)}
							class="px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer
								{chartMetric === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'}"
						>
							{tab.label}
						</button>
					{/each}
				</div>
			</div>

			{#if stats.trend.length > 0}
				<div class="overflow-x-auto pb-2">
					<div class="min-w-[520px] h-52 flex items-end gap-1.5 pt-6 px-1 border-b border-slate-100">
						{#each stats.trend as point (point.key)}
							{@const val = Number(point[chartMetric] || 0)}
							{@const pct = Math.max(val > 0 ? 6 : 1.5, Math.round((val / maxTrendVal) * 100))}
							<div class="flex-1 flex flex-col items-center justify-end h-full group relative min-w-[14px]">
								<!-- Hover Tooltip -->
								<div
									class="opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-20 bg-slate-900 text-white text-[11px] font-semibold rounded-lg px-2.5 py-1.5 whitespace-nowrap shadow-lg"
								>
									<div class="font-bold text-emerald-300">{point.label}</div>
									<div>{point.visits} kunjungan • {point.uniqueVisitors} user</div>
									<div>{point.plays} putar • {point.listenMinutes} mnt dengar</div>
								</div>

								{#if val > 0 && stats.trend.length <= 31}
									<span class="text-[10px] font-bold text-slate-500 mb-1">{val}</span>
								{/if}

								<div
									class="w-full max-w-[28px] rounded-t-md transition-all duration-300
										{val > 0
											? chartMetric === 'plays' || chartMetric === 'listenMinutes'
												? 'bg-teal-500 group-hover:bg-teal-600'
												: 'bg-emerald-500 group-hover:bg-emerald-600'
											: 'bg-slate-100'}"
									style="height: {pct}%"
								></div>
							</div>
						{/each}
					</div>

					<div class="min-w-[520px] flex items-center gap-1.5 mt-2 px-1">
						{#each stats.trend as point, idx (point.key)}
							{@const step = stats.trend.length > 30 ? 5 : stats.trend.length > 16 ? 2 : 1}
							<div class="flex-1 text-center min-w-[14px]">
								{#if idx % step === 0 || idx === stats.trend.length - 1}
									<span class="text-[10px] font-semibold text-slate-400">{point.label}</span>
								{/if}
							</div>
						{/each}
					</div>
				</div>
			{:else}
				<div class="py-12 text-center text-xs text-slate-400">
					Belum ada data grafik pada rentang waktu ini.
				</div>
			{/if}
		</section>

		<!-- Two-column: Top Stations + Visitor Origins -->
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
			<!-- Stasiun Radio yang Diputar (7 cols) -->
			<section class="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
				<div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
					<div>
						<h2 class="text-base font-extrabold text-slate-900">Stasiun yang Diputar Pengunjung</h2>
						<p class="text-xs text-slate-500">Klik nama stasiun untuk memfilter pengunjung stasiun tersebut</p>
					</div>
					<span class="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
						{stats.topStations.length} Stasiun
					</span>
				</div>

				{#if stats.topStations.length > 0}
					<div class="divide-y divide-slate-100">
						{#each stats.topStations as st, idx (st.key)}
							{@const filterValue = st.stationId || st.key}
							{@const isSelected = f.stationId === filterValue}
							{@const widthPct = Math.max(4, Math.round((st.plays / maxStationPlays) * 100))}
							<div
								class="px-6 py-3.5 hover:bg-slate-50/90 transition {isSelected ? 'bg-emerald-50/60' : ''}"
							>
								<div class="flex items-center justify-between gap-3">
									<div class="flex items-center gap-3 min-w-0">
										<span
											class="w-6 h-6 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0
												{idx === 0
													? 'bg-amber-100 text-amber-800'
													: idx === 1
														? 'bg-slate-200 text-slate-700'
														: idx === 2
															? 'bg-orange-100 text-orange-800'
															: 'bg-slate-100 text-slate-500'}"
										>
											{idx + 1}
										</span>
										<div class="min-w-0">
											<div class="flex items-center gap-2 flex-wrap">
												<button
													type="button"
													onclick={() =>
														applyFilter({ station: isSelected ? 'all' : filterValue })}
													class="text-sm font-bold text-slate-900 hover:text-emerald-700 truncate text-left cursor-pointer"
												>
													{st.name}
												</button>
												{#if st.liveCount > 0}
													<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
														<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
														{st.liveCount} live
													</span>
												{/if}
											</div>
											<div class="text-[11px] text-slate-400">
												{st.city || ' Indonesia'} • Rata-rata dengar {formatDuration(st.avgDurationSec)}
											</div>
										</div>
									</div>

									<div class="text-right shrink-0">
										<div class="text-sm font-extrabold text-slate-900">
											{st.plays.toLocaleString('id-ID')}x
											<span class="text-[11px] font-semibold text-slate-400">putar</span>
										</div>
										<div class="text-[11px] font-semibold text-emerald-700">
											{st.uniqueListeners} user • {formatDuration(st.totalDurationSec)}
										</div>
									</div>
								</div>

								<div class="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
									<div
										class="h-full bg-emerald-500 rounded-full transition-all duration-300"
										style="width: {widthPct}%"
									></div>
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<div class="p-10 text-center text-slate-400 my-auto">
						<p class="text-sm font-bold text-slate-600">Belum ada pemutaran stasiun radio</p>
						<p class="text-xs mt-1">Data stasiun akan muncul otomatis saat pengunjung memutar radio.</p>
					</div>
				{/if}
			</section>

			<!-- Asal Lokasi Pengunjung: Kota & Negara (5 cols) -->
			<section class="lg:col-span-5 space-y-6">
				<!-- Kota Teratas -->
				<div class="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
					<div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
						<div>
							<h2 class="text-base font-extrabold text-slate-900">Kota / Wilayah Pengunjung</h2>
							<p class="text-xs text-slate-500">Klik nama kota untuk memfilter</p>
						</div>
					</div>

					{#if stats.topCities.length > 0}
						<div class="divide-y divide-slate-100 max-h-80 overflow-y-auto">
							{#each stats.topCities as c}
								{@const cityParam = c.city === 'Tidak diketahui' ? '__unknown__' : c.city}
								{@const isSelected = f.city === cityParam}
								<button
									type="button"
									onclick={() => applyFilter({ city: isSelected ? 'all' : cityParam })}
									class="w-full px-6 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 text-left transition cursor-pointer
										{isSelected ? 'bg-indigo-50/70' : ''}"
								>
									<div class="min-w-0">
										<div class="text-xs font-bold text-slate-900 flex items-center gap-1.5 truncate">
											<span>{countryFlag(c.countryCode)}</span>
											<span class="truncate">{c.city}</span>
										</div>
										<div class="text-[11px] text-slate-400 truncate">
											{[c.region, c.country].filter(Boolean).join(', ') || 'Lokasi umum'} • Rata-rata {formatDuration(c.avgDurationSec)}
										</div>
									</div>
									<div class="text-right shrink-0">
										<div class="text-xs font-extrabold text-slate-900">{c.uniqueVisitors} user</div>
										<div class="text-[11px] text-slate-400">{c.visits} sesi ({c.sharePct}%)</div>
									</div>
								</button>
							{/each}
						</div>
					{:else}
						<div class="p-8 text-center text-xs text-slate-400">Belum ada data lokasi kota.</div>
					{/if}
				</div>

				<!-- Negara Teratas -->
				<div class="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
					<div class="px-6 py-4 border-b border-slate-100">
						<h2 class="text-base font-extrabold text-slate-900">Negara Asal</h2>
					</div>

					{#if stats.topCountries.length > 0}
						<div class="divide-y divide-slate-100">
							{#each stats.topCountries as c}
								{@const countryParam = c.country === 'Tidak diketahui' ? '__unknown__' : c.country}
								{@const isSelected = f.country === countryParam}
								<button
									type="button"
									onclick={() => applyFilter({ country: isSelected ? 'all' : countryParam })}
									class="w-full px-6 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 text-left transition cursor-pointer
										{isSelected ? 'bg-blue-50/70' : ''}"
								>
									<div class="flex items-center gap-2 min-w-0">
										<span class="text-base">{countryFlag(c.countryCode)}</span>
										<span class="text-xs font-bold text-slate-800 truncate">{c.country}</span>
									</div>
									<div class="text-xs font-bold text-slate-700 shrink-0">
										{c.uniqueVisitors} user
										<span class="text-slate-400 font-semibold">({c.sharePct}%)</span>
									</div>
								</button>
							{/each}
						</div>
					{:else}
						<div class="p-8 text-center text-xs text-slate-400">Belum ada data negara.</div>
					{/if}
				</div>
			</section>
		</div>

		<!-- Referrer, Device & Tech Breakdown -->
		<section class="grid grid-cols-1 md:grid-cols-3 gap-6">
			<!-- Sumber Trafik -->
			<div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
				<h3 class="text-sm font-extrabold text-slate-900 mb-3">Sumber Kedatangan</h3>
				{#if stats.topReferrers.length > 0}
					<div class="space-y-2.5">
						{#each stats.topReferrers as ref}
							<div>
								<div class="flex items-center justify-between text-xs mb-1">
									<span class="font-bold text-slate-700 truncate">{ref.name}</span>
									<span class="font-semibold text-slate-500">{ref.visits} ({ref.sharePct}%)</span>
								</div>
								<div class="h-1.5 bg-slate-100 rounded-full overflow-hidden">
									<div class="h-full bg-emerald-500 rounded-full" style="width: {Math.max(4, ref.sharePct)}%"></div>
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-xs text-slate-400">Belum ada data sumber trafik.</p>
				{/if}
			</div>

			<!-- Perangkat -->
			<div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
				<h3 class="text-sm font-extrabold text-slate-900 mb-3">Jenis Perangkat</h3>
				{#if stats.devices.length > 0}
					<div class="space-y-2.5">
						{#each stats.devices as dev}
							<div>
								<div class="flex items-center justify-between text-xs mb-1">
									<span class="font-bold text-slate-700">{deviceLabel(dev.type)}</span>
									<span class="font-semibold text-slate-500">{dev.visits} ({dev.sharePct}%)</span>
								</div>
								<div class="h-1.5 bg-slate-100 rounded-full overflow-hidden">
									<div class="h-full bg-blue-500 rounded-full" style="width: {Math.max(4, dev.sharePct)}%"></div>
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-xs text-slate-400">Belum ada data perangkat.</p>
				{/if}
			</div>

			<!-- Sistem Operasi & Browser -->
			<div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
				<h3 class="text-sm font-extrabold text-slate-900 mb-3">Sistem Operasi & Browser</h3>
				{#if stats.operatingSystems.length > 0}
					<div class="space-y-2">
						{#each stats.operatingSystems as item}
							<div class="flex items-center justify-between text-xs">
								<span class="font-semibold text-slate-700">{item.name}</span>
								<span class="text-slate-500 font-bold">{item.sharePct}%</span>
							</div>
						{/each}
					</div>
					{#if stats.browsers.length > 0}
						<div class="border-t border-slate-100 mt-3 pt-3 flex flex-wrap gap-1.5">
							{#each stats.browsers as br}
								<span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">
									{br.name}: {br.sharePct}%
								</span>
							{/each}
						</div>
					{/if}
				{:else}
					<p class="text-xs text-slate-400">Belum ada data OS & browser.</p>
				{/if}
			</div>
		</section>

		<!-- Recent Visitor Sessions Table -->
		<section class="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
			<div class="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="text-base font-extrabold text-slate-900">Riwayat Kunjungan & Aktivitas Pengunjung</h2>
					<p class="text-xs text-slate-500">
						Detail setiap kunjungan: lokasi asal, berapa lama di web, dan stasiun apa saja yang diputar
					</p>
				</div>

				<button
					type="button"
					onclick={() => (confirmClearModal = true)}
					class="text-xs font-bold text-slate-500 hover:text-rose-600 bg-slate-100 hover:bg-rose-50 px-3 py-1.5 rounded-xl transition cursor-pointer"
				>
					Kelola / Bersihkan Data
				</button>
			</div>

			{#if stats.recentSessions.length > 0}
				<div class="overflow-x-auto">
					<table class="w-full text-left border-collapse">
						<thead>
							<tr class="bg-slate-50 border-b border-slate-200/70 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
								<th class="py-3.5 pl-6 pr-3">Waktu Masuk (WIB)</th>
								<th class="py-3.5 px-3">Pengunjung & Lokasi</th>
								<th class="py-3.5 px-3">Perangkat & Sumber</th>
								<th class="py-3.5 px-3">Lama di Web</th>
								<th class="py-3.5 pl-3 pr-6">Stasiun yang Diputar</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-slate-100 text-xs text-slate-700">
							{#each stats.recentSessions as s (s.id)}
								<tr class="hover:bg-slate-50/80 transition-colors">
									<td class="py-3.5 pl-6 pr-3 whitespace-nowrap align-top">
										<div class="font-bold text-slate-900">{formatDateTime(s.startedAt)}</div>
										{#if s.isOnline}
											<span class="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
												<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
												Sedang Aktif
											</span>
										{:else}
											<span class="text-[11px] text-slate-400">ID #{s.visitorShortId}</span>
										{/if}
									</td>

									<td class="py-3.5 px-3 align-top">
										<div class="font-bold text-slate-900 flex items-center gap-1.5">
											<span>{countryFlag(s.countryCode)}</span>
											<span>{s.city || 'Kota tidak terdeteksi'}</span>
										</div>
										<div class="text-[11px] text-slate-400">
											{[s.region, s.country].filter(Boolean).join(', ') || '-'}
										</div>
									</td>

									<td class="py-3.5 px-3 align-top whitespace-nowrap">
										<div class="font-semibold text-slate-800">
											{deviceLabel(s.deviceType)} • {s.os || '-'}
										</div>
										<div class="text-[11px] text-slate-400">
											{s.browser || '-'} • {s.referrer || 'Langsung'}
										</div>
									</td>

									<td class="py-3.5 px-3 align-top whitespace-nowrap">
										<span class="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 font-bold">
											{formatDuration(s.durationSec)}
										</span>
										{#if s.listenDurationSec > 0}
											<div class="text-[11px] text-emerald-600 font-semibold mt-1">
												Dengar: {formatDuration(s.listenDurationSec)}
											</div>
										{/if}
									</td>

									<td class="py-3.5 pl-3 pr-6 align-top">
										{#if s.plays.length > 0}
											<div class="flex flex-wrap gap-1.5">
												{#each s.plays as p (p.id)}
													<span
														class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border
															{p.isPlayingNow
																? 'bg-emerald-100 text-emerald-900 border-emerald-300'
																: 'bg-emerald-50/70 text-emerald-800 border-emerald-200/80'}"
													>
														{#if p.isPlayingNow}
															<span class="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
														{/if}
														<span>{p.stationName}</span>
														<span class="text-emerald-600/80 font-semibold">
															({formatDuration(p.durationSec)})
														</span>
													</span>
												{/each}
											</div>
										{:else}
											<span class="text-slate-400 italic">Tidak memutar radio</span>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>

				<!-- Pagination -->
				{#if stats.pagination.totalPages > 1}
					<div class="px-6 py-4 border-t border-slate-100 flex items-center justify-between text-xs">
						<span class="text-slate-500 font-semibold">
							Halaman {stats.pagination.page} dari {stats.pagination.totalPages} ({stats.pagination.totalItems} kunjungan)
						</span>
						<div class="flex items-center gap-2">
							<button
								type="button"
								disabled={stats.pagination.page <= 1}
								onclick={() => applyFilter({ page: stats.pagination.page - 1 })}
								class="px-3 py-1.5 rounded-xl font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
							>
								← Sebelumnya
							</button>
							<button
								type="button"
								disabled={stats.pagination.page >= stats.pagination.totalPages}
								onclick={() => applyFilter({ page: stats.pagination.page + 1 })}
								class="px-3 py-1.5 rounded-xl font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
							>
								Berikutnya →
							</button>
						</div>
					</div>
				{/if}
			{:else}
				<div class="p-12 text-center text-slate-400">
					<p class="text-sm font-bold text-slate-600 mb-1">Belum ada riwayat kunjungan yang cocok</p>
					<p class="text-xs text-slate-500">Coba ubah filter rentang waktu atau buka halaman publik untuk mulai merekam kunjungan.</p>
				</div>
			{/if}
		</section>
	</main>

	<!-- Modal Bersihkan Data -->
	{#if confirmClearModal}
		<div
			class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
			role="dialog"
			aria-modal="true"
		>
			<div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
				<h3 class="text-base font-extrabold text-slate-900">Bersihkan Data Analitik</h3>
				<p class="text-xs text-slate-500">
					Pilih cakupan data log analitik yang ingin dihapus dari database:
				</p>

				<form
					method="POST"
					action="?/clearData"
					use:enhance={() => {
						return async ({ update }) => {
							await update();
							confirmClearModal = false;
						};
					}}
					class="space-y-4"
				>
					<div class="space-y-2">
						<label class="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
							<input type="radio" name="mode" value="older_90d" bind:group={clearMode} />
							<div>
								<div class="text-xs font-bold text-slate-800">Hapus data lebih lama dari 90 hari</div>
								<div class="text-[11px] text-slate-400">Menjaga ukuran database tetap ringan</div>
							</div>
						</label>

						<label class="flex items-center gap-2.5 p-3 rounded-xl border border-rose-200 bg-rose-50/40 cursor-pointer hover:bg-rose-50">
							<input type="radio" name="mode" value="all" bind:group={clearMode} />
							<div>
								<div class="text-xs font-bold text-rose-800">Reset semua data analitik</div>
								<div class="text-[11px] text-rose-500">Menghapus seluruh riwayat kunjungan & putar</div>
							</div>
						</label>
					</div>

					<div class="flex items-center justify-end gap-2 pt-2">
						<button
							type="button"
							onclick={() => (confirmClearModal = false)}
							class="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
						>
							Batal
						</button>
						<button
							type="submit"
							class="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
						>
							Konfirmasi Hapus
						</button>
					</div>
				</form>
			</div>
		</div>
	{/if}
</div>

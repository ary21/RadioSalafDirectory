<script lang="ts">
	import { deserialize } from '$app/forms';

	let { data }: { data: any } = $props();

	type StationRow = {
		id: string;
		name: string;
		city: string | null;
		frequencyLabel: string | null;
		websiteUrl: string | null;
		streamUrl: string | null;
		tags: string | null;
		sortOrder: number;
		status: string;
		visibility: string;
		permissionNote: string | null;
	};

	let stationsList = $state<StationRow[]>([]);
	let initializedFromServer = false;

	$effect(() => {
		if (!initializedFromServer && data?.stations) {
			stationsList = [...data.stations];
			initializedFromServer = true;
		}
	});

	let searchFilter = $state('');

	let filteredStations = $derived.by(() => {
		const q = searchFilter.trim().toLowerCase();
		if (!q) return stationsList;
		return stationsList.filter((s) =>
			[s.name, s.city, s.frequencyLabel, s.tags, s.status].filter(Boolean).join(' ').toLowerCase().includes(q)
		);
	});

	// Live stats derived from reactive stationsList
	let totalStations = $derived(stationsList.length);
	let publicStations = $derived(stationsList.filter((s) => s.status === 'APPROVED_PUBLIC').length);
	let privateStations = $derived(stationsList.filter((s) => s.status === 'APPROVED_PRIVATE').length);
	let pendingStations = $derived(stationsList.filter((s) => s.status.startsWith('PENDING')).length);

	function formatShortDuration(sec: number): string {
		const s = Math.max(0, Math.round(sec || 0));
		if (s < 60) return `${s} dtk`;
		const h = Math.floor(s / 3600);
		const m = Math.floor((s % 3600) / 60);
		if (h > 0) return m > 0 ? `${h}j ${m}m` : `${h} jam`;
		return `${m} mnt`;
	}

	// Toast / Save status indicator
	let toastMessage = $state('');
	let toastType = $state<'success' | 'error'>('success');
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	function showToast(msg: string, type: 'success' | 'error' = 'success') {
		toastMessage = msg;
		toastType = type;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toastMessage = '';
		}, 3000);
	}

	// Reordering state (Drag & Drop + Up/Down buttons)
	let draggingIndex = $state<number | null>(null);
	let dragOverIndex = $state<number | null>(null);
	let savingOrder = $state(false);
	let reorderTimer: ReturnType<typeof setTimeout> | null = null;

	function applySequentialNumbers(list: StationRow[]): StationRow[] {
		return list.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
	}

	function scheduleSaveOrder() {
		savingOrder = true;
		if (reorderTimer) clearTimeout(reorderTimer);
		reorderTimer = setTimeout(async () => {
			try {
				const fd = new FormData();
				fd.set('orderedIds', JSON.stringify(stationsList.map((s) => s.id)));
				const res = await fetch('?/reorder', {
					method: 'POST',
					headers: { accept: 'application/json' },
					body: fd
				});
				const result = deserialize(await res.text());
				if (result.type === 'success') {
					showToast('Urutan tampil publik disimpan.');
				} else {
					showToast('Gagal menyimpan urutan.', 'error');
				}
			} catch {
				showToast('Gagal menyimpan urutan (masalah jaringan).', 'error');
			} finally {
				savingOrder = false;
			}
		}, 350);
	}

	function moveStation(index: number, direction: -1 | 1) {
		const target = index + direction;
		if (target < 0 || target >= stationsList.length) return;
		const copy = [...stationsList];
		const [moved] = copy.splice(index, 1);
		copy.splice(target, 0, moved);
		stationsList = applySequentialNumbers(copy);
		scheduleSaveOrder();
	}

	function onDragStart(index: number, e: DragEvent) {
		if (searchFilter.trim()) return;
		draggingIndex = index;
		if (e.dataTransfer) {
			e.dataTransfer.effectAllowed = 'move';
		}
	}

	function onDragOver(index: number, e: DragEvent) {
		if (draggingIndex === null || searchFilter.trim()) return;
		e.preventDefault();
		dragOverIndex = index;
	}

	function onDrop(index: number, e: DragEvent) {
		e.preventDefault();
		if (draggingIndex === null || draggingIndex === index || searchFilter.trim()) {
			draggingIndex = null;
			dragOverIndex = null;
			return;
		}
		const copy = [...stationsList];
		const [moved] = copy.splice(draggingIndex, 1);
		copy.splice(index, 0, moved);
		stationsList = applySequentialNumbers(copy);
		draggingIndex = null;
		dragOverIndex = null;
		scheduleSaveOrder();
	}

	function onDragEnd() {
		draggingIndex = null;
		dragOverIndex = null;
	}

	// Modal Create / Edit State
	let modalOpen = $state(false);
	let modalMode = $state<'create' | 'edit'>('edit');
	let savingModal = $state(false);
	let deletingModal = $state(false);
	let confirmDeleteStep = $state(false);
	let modalError = $state('');
	let fieldErrors = $state<Record<string, string>>({});

	let formId = $state('');
	let formName = $state('');
	let formCity = $state('');
	let formFrequencyLabel = $state('');
	let formWebsiteUrl = $state('');
	let formStreamUrl = $state('');
	let formTags = $state('');
	let formStatus = $state('PENDING_REVIEW');
	let formVisibility = $state('PRIVATE');
	let formSortOrder = $state(1);
	let formPermissionNote = $state('');

	function openCreateModal() {
		modalMode = 'create';
		formId = '';
		formName = '';
		formCity = '';
		formFrequencyLabel = '';
		formWebsiteUrl = '';
		formStreamUrl = '';
		formTags = '';
		formStatus = 'APPROVED_PUBLIC';
		formVisibility = 'PUBLIC';
		formSortOrder = stationsList.length + 1;
		formPermissionNote = '';
		modalError = '';
		fieldErrors = {};
		confirmDeleteStep = false;
		modalOpen = true;
	}

	function openEditModal(station: StationRow) {
		modalMode = 'edit';
		formId = station.id;
		formName = station.name;
		formCity = station.city ?? '';
		formFrequencyLabel = station.frequencyLabel ?? '';
		formWebsiteUrl = station.websiteUrl ?? '';
		formStreamUrl = station.streamUrl ?? '';
		formTags = station.tags ?? '';
		formStatus = station.status;
		formVisibility = station.visibility;
		formSortOrder = station.sortOrder || 1;
		formPermissionNote = station.permissionNote ?? '';
		modalError = '';
		fieldErrors = {};
		confirmDeleteStep = false;
		modalOpen = true;
	}

	function closeModal() {
		if (savingModal || deletingModal) return;
		modalOpen = false;
		confirmDeleteStep = false;
	}

	function handleStatusChange(newStatus: string) {
		formStatus = newStatus;
		if (newStatus === 'APPROVED_PUBLIC') {
			formVisibility = 'PUBLIC';
		} else if (newStatus === 'REJECTED' || newStatus === 'APPROVED_PRIVATE') {
			formVisibility = 'PRIVATE';
		}
	}

	async function handleSaveModal(e: Event) {
		e.preventDefault();
		savingModal = true;
		modalError = '';
		fieldErrors = {};

		const fd = new FormData();
		if (modalMode === 'edit') fd.set('id', formId);
		fd.set('name', formName);
		fd.set('city', formCity);
		fd.set('frequencyLabel', formFrequencyLabel);
		fd.set('websiteUrl', formWebsiteUrl);
		fd.set('streamUrl', formStreamUrl);
		fd.set('tags', formTags);
		fd.set('status', formStatus);
		fd.set('visibility', formVisibility);
		fd.set('sortOrder', String(formSortOrder));
		fd.set('permissionNote', formPermissionNote);

		const endpoint = modalMode === 'create' ? '?/create' : '?/update';

		try {
			const res = await fetch(endpoint, {
				method: 'POST',
				headers: { accept: 'application/json' },
				body: fd
			});
			const result = deserialize(await res.text());

			if (result.type === 'success' && result.data?.station) {
				const saved = result.data.station as StationRow;
				const desiredPos = Math.max(1, Math.min(stationsList.length + (modalMode === 'create' ? 1 : 0), saved.sortOrder || 1));

				let nextList: StationRow[];
				if (modalMode === 'create') {
					const copy = [...stationsList];
					copy.splice(desiredPos - 1, 0, saved);
					nextList = applySequentialNumbers(copy);
				} else {
					const prevIdx = stationsList.findIndex((s) => s.id === saved.id);
					const copy = stationsList.map((s) => (s.id === saved.id ? saved : s));
					if (prevIdx !== -1 && prevIdx !== desiredPos - 1) {
						const [moved] = copy.splice(prevIdx, 1);
						copy.splice(desiredPos - 1, 0, moved);
						nextList = applySequentialNumbers(copy);
						stationsList = nextList;
						scheduleSaveOrder();
					} else {
						nextList = copy;
					}
				}

				stationsList = nextList;
				if (modalMode === 'create' && desiredPos <= stationsList.length) {
					scheduleSaveOrder();
				}

				modalOpen = false;
				showToast(modalMode === 'create' ? `Stasiun "${saved.name}" ditambahkan.` : `Perubahan "${saved.name}" disimpan.`);
			} else if (result.type === 'failure') {
				fieldErrors = (result.data?.errors as Record<string, string>) ?? {};
				modalError = String(result.data?.message || 'Periksa kembali data yang dimasukkan.');
			} else {
				modalError = 'Terjadi kesalahan saat menyimpan data.';
			}
		} catch {
			modalError = 'Gagal terhubung ke server. Periksa koneksi Anda.';
		} finally {
			savingModal = false;
		}
	}

	async function handleDeleteModal() {
		if (!formId) return;
		if (!confirmDeleteStep) {
			confirmDeleteStep = true;
			return;
		}

		deletingModal = true;
		modalError = '';

		try {
			const fd = new FormData();
			fd.set('id', formId);
			const res = await fetch('?/delete', {
				method: 'POST',
				headers: { accept: 'application/json' },
				body: fd
			});
			const result = deserialize(await res.text());
			if (result.type === 'success') {
				const removedName = formName;
				stationsList = applySequentialNumbers(stationsList.filter((s) => s.id !== formId));
				if (stationsList.length > 0) scheduleSaveOrder();
				modalOpen = false;
				showToast(`Stasiun "${removedName}" telah dihapus.`);
			} else {
				modalError = 'Gagal menghapus stasiun.';
			}
		} catch {
			modalError = 'Gagal menghapus stasiun (masalah jaringan).';
		} finally {
			deletingModal = false;
			confirmDeleteStep = false;
		}
	}
</script>

<svelte:head>
	<title>Dashboard Admin — Radio Salaf Directory</title>
</svelte:head>

<div class="min-h-screen bg-slate-50 flex flex-col text-slate-900">
	<!-- Header -->
	<header class="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
		<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
			<div class="flex items-center gap-3 min-w-0">
				<a
					href="/"
					class="bg-emerald-600 text-white p-2 rounded-xl shadow-md shadow-emerald-500/10 shrink-0"
					title="Lihat Halaman Publik"
					aria-label="Kembali ke Halaman Utama"
				>
					<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
					</svg>
				</a>
				<div class="min-w-0">
					<span class="text-sm font-extrabold tracking-tight text-slate-900 block truncate">Dashboard Control Panel</span>
					<span class="text-xs block font-semibold text-slate-400 truncate">Masuk sebagai: {data.admin.email}</span>
				</div>
			</div>

			<div class="flex items-center gap-2 shrink-0">
				<a
					href="/admin/account"
					class="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3.5 py-2.5 rounded-xl transition-all"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z" />
					</svg>
					<span class="hidden sm:inline">Akun & Password</span>
				</a>
				<form action="/admin/logout" method="post">
					<button
						type="submit"
						class="text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-4 py-2.5 rounded-xl cursor-pointer transition-all"
					>
						Keluar
					</button>
				</form>
			</div>
		</div>
	</header>

	<!-- Floating Toast Notification -->
	{#if toastMessage}
		<div class="fixed bottom-5 right-5 z-50">
			<div
				class="flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-bold
					{toastType === 'error'
						? 'bg-rose-600 text-white border-rose-500'
						: 'bg-slate-900 text-white border-slate-800'}"
			>
				<span class="w-2 h-2 rounded-full {toastType === 'error' ? 'bg-rose-200' : 'bg-emerald-400'}"></span>
				<span>{toastMessage}</span>
			</div>
		</div>
	{/if}

	<!-- Content -->
	<main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
		<!-- Action buttons & Navigation -->
		<div class="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
			<div>
				<h2 class="text-lg font-bold text-slate-900">Manajemen Direktori & Urutan Publik</h2>
				<p class="text-xs text-slate-500 mt-0.5">
					Sunting stasiun langsung lewat pop-up modal dan geser/klik panah urutan untuk mengatur posisi tampil di Halaman Publik.
				</p>
			</div>
			<div class="flex flex-wrap items-center gap-2.5">
				<a
					href="/admin/analytics"
					class="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-emerald-800 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded-xl transition-all"
				>
					<svg class="w-4 h-4 text-emerald-600" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
					</svg>
					<span>Statistik Pengunjung</span>
					{#if data.quickAnalytics?.liveVisitors > 0}
						<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px]">
							{data.quickAnalytics.liveVisitors} live
						</span>
					{/if}
				</a>
				<a
					href="/admin/submissions"
					class="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-slate-700 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.03 0 1.9.693 2.166 1.638m-7.377 2.24a4.5 4.5 0 1 1 9.01 0c0 .027-.001.053-.003.08m-9.004-.08a5.22 5.22 0 0 0-.012.285V16.5a2.25 2.25 0 0 0 2.25 2.25h1.278m0-16.5a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 13.5 15h1.5a2.25 2.25 0 0 0 2.25-2.25V7.5" />
					</svg>
					Moderasi Usulan Publik
				</a>
				<button
					type="button"
					onclick={openCreateModal}
					class="flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-all shadow-md shadow-emerald-500/10 cursor-pointer"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
					</svg>
					Tambah Stasiun
				</button>
			</div>
		</div>

		<!-- Quick Stats Card -->
		<div class="grid grid-cols-2 md:grid-cols-4 gap-4">
			<div class="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
				<span class="text-xs font-bold text-slate-400 uppercase tracking-wider block">Total Stasiun</span>
				<span class="text-3xl font-extrabold text-slate-900 block mt-1">{totalStations}</span>
			</div>
			<div class="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
				<span class="text-xs font-bold text-slate-400 uppercase tracking-wider block">Aktif Publik</span>
				<span class="text-3xl font-extrabold text-emerald-600 block mt-1">{publicStations}</span>
			</div>
			<div class="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
				<span class="text-xs font-bold text-slate-400 uppercase tracking-wider block">Aktif Privat</span>
				<span class="text-3xl font-extrabold text-blue-600 block mt-1">{privateStations}</span>
			</div>
			<div class="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
				<span class="text-xs font-bold text-slate-400 uppercase tracking-wider block">Menunggu Izin/Tinjauan</span>
				<span class="text-3xl font-extrabold text-amber-500 block mt-1">{pendingStations}</span>
			</div>
		</div>

		{#if data.quickAnalytics}
			<!-- Quick Visitor Analytics Summary Banner -->
			<div class="bg-white rounded-2xl border border-emerald-200/80 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
				<div class="flex items-start sm:items-center gap-3.5">
					<div class="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
						<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />
						</svg>
					</div>
					<div>
						<div class="flex items-center gap-2 flex-wrap">
							<h3 class="text-sm font-extrabold text-slate-900">Ringkasan Pengunjung (7 Hari Terakhir)</h3>
							{#if data.quickAnalytics.liveVisitors > 0}
								<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
									<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
									{data.quickAnalytics.liveVisitors} sedang di web
								</span>
							{/if}
						</div>
						<p class="text-xs text-slate-500 mt-0.5">
							<strong>{data.quickAnalytics.uniqueVisitors7d}</strong> user unik ({data.quickAnalytics.totalVisits7d} kunjungan) • Rata-rata di web <strong>{formatShortDuration(data.quickAnalytics.avgDurationSec7d)}</strong> • <strong>{data.quickAnalytics.plays7d}x</strong> putar stasiun radio
						</p>
					</div>
				</div>

				<a
					href="/admin/analytics"
					class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 transition shrink-0"
				>
					<span>Lihat Lokasi, Stasiun & Filter Lengkap</span>
					<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
					</svg>
				</a>
			</div>
		{/if}

		<!-- Stations Table Section -->
		<div class="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
			<div class="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
				<div class="flex items-center gap-3">
					<h3 class="font-bold text-slate-950 text-base">Daftar & Urutan Stasiun</h3>
					{#if savingOrder}
						<span class="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full animate-pulse">
							Menyimpan urutan...
						</span>
					{:else}
						<span class="text-[11px] text-slate-400 hidden sm:inline">
							Tarik baris (⋮⋮) atau klik ↑↓ untuk mengatur urutan tampil
						</span>
					{/if}
				</div>

				<div class="relative w-full sm:w-64">
					<input
						type="search"
						bind:value={searchFilter}
						placeholder="Filter nama atau kota..."
						class="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 text-slate-900 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
					/>
					<svg class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.602 10.602Z" />
					</svg>
				</div>
			</div>

			{#if filteredStations.length}
				<div class="overflow-x-auto">
					<table class="w-full text-left border-collapse">
						<thead>
							<tr class="bg-slate-50 border-b border-slate-200/70 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
								<th class="py-3.5 pl-5 pr-3 w-32">Urutan</th>
								<th class="py-3.5 px-4">Nama Stasiun</th>
								<th class="py-3.5 px-4">Status & Visibilitas</th>
								<th class="py-3.5 px-4">Kota / Frekuensi</th>
								<th class="py-3.5 px-4">Stream</th>
								<th class="py-3.5 pl-4 pr-6 text-right">Aksi</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-slate-100 text-sm text-slate-700">
							{#each filteredStations as s, idx (s.id)}
								{@const isFiltered = Boolean(searchFilter.trim())}
								<tr
									draggable={!isFiltered}
									ondragstart={(e) => onDragStart(idx, e)}
									ondragover={(e) => onDragOver(idx, e)}
									ondrop={(e) => onDrop(idx, e)}
									ondragend={onDragEnd}
									class="transition-colors
										{dragOverIndex === idx && draggingIndex !== idx
											? 'bg-emerald-50/90 border-t-2 border-emerald-500'
											: 'hover:bg-slate-50/80'}
										{draggingIndex === idx ? 'opacity-45' : ''}"
								>
									<!-- Order & Up/Down Controls -->
									<td class="py-3.5 pl-5 pr-3 whitespace-nowrap">
										<div class="flex items-center gap-1.5">
											{#if !isFiltered}
												<span
													class="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 p-1 select-none"
													title="Tarik untuk memindahkan urutan"
												>
													<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
														<path d="M7 4a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm0 6a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm0 6a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm9-12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm0 6a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Zm0 6a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z" />
													</svg>
												</span>
											{/if}

											<span class="inline-flex items-center justify-center min-w-[1.75rem] h-6 px-1.5 rounded-md bg-slate-100 text-slate-700 text-xs font-bold">
												{s.sortOrder || idx + 1}
											</span>

											{#if !isFiltered}
												<div class="flex flex-col gap-0.5 ml-0.5">
													<button
														type="button"
														disabled={idx === 0}
														onclick={() => moveStation(idx, -1)}
														class="p-0.5 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
														title="Naikkan urutan"
														aria-label="Naikkan {s.name}"
													>
														<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
															<path stroke-linecap="round" stroke-linejoin="round" d="m4.5 15.75 7.5-7.5 7.5 7.5" />
														</svg>
													</button>
													<button
														type="button"
														disabled={idx === filteredStations.length - 1}
														onclick={() => moveStation(idx, 1)}
														class="p-0.5 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
														title="Turunkan urutan"
														aria-label="Turunkan {s.name}"
													>
														<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
															<path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
														</svg>
													</button>
												</div>
											{/if}
										</div>
									</td>

									<!-- Station Name -->
									<td class="py-3.5 px-4">
										<button
											type="button"
											onclick={() => openEditModal(s)}
											class="font-bold text-slate-900 hover:text-emerald-700 text-left cursor-pointer transition"
										>
											{s.name}
										</button>
										{#if s.tags}
											<div class="text-[11px] text-slate-400 truncate max-w-xs mt-0.5">
												{s.tags}
											</div>
										{/if}
									</td>

									<!-- Status & Visibility -->
									<td class="py-3.5 px-4 whitespace-nowrap">
										<div class="flex items-center gap-1.5">
											{#if s.status === 'APPROVED_PUBLIC'}
												<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
													Disetujui Publik
												</span>
											{:else if s.status === 'APPROVED_PRIVATE'}
												<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
													Disetujui Privat
												</span>
											{:else if s.status === 'PENDING_PERMISSION'}
												<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
													Menunggu Izin
												</span>
											{:else if s.status === 'PENDING_REVIEW'}
												<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
													Perlu Tinjauan
												</span>
											{:else}
												<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
													Ditolak
												</span>
											{/if}

											{#if s.visibility === 'PUBLIC'}
												<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
													Publik
												</span>
											{:else}
												<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
													Privat
												</span>
											{/if}
										</div>
									</td>

									<!-- City / Frequency -->
									<td class="py-3.5 px-4 text-xs text-slate-600">
										<div>{s.city || '-'}</div>
										{#if s.frequencyLabel}
											<div class="text-[11px] text-slate-400 font-semibold">{s.frequencyLabel}</div>
										{/if}
									</td>

									<!-- Stream Indicator -->
									<td class="py-3.5 px-4 whitespace-nowrap">
										{#if s.streamUrl}
											<span class="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
												<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
												Ada URL
											</span>
										{:else}
											<span class="text-xs text-slate-400 italic">Belum ada</span>
										{/if}
									</td>

									<!-- Edit Modal Trigger -->
									<td class="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
										<button
											type="button"
											onclick={() => openEditModal(s)}
											class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/70 transition cursor-pointer"
										>
											<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24">
												<path stroke-linecap="round" stroke-linejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
											</svg>
											Edit
										</button>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<div class="p-12 text-center text-slate-400">
					<p class="text-sm font-semibold text-slate-600 mb-1">Tidak ada stasiun yang ditemukan</p>
					<p class="text-xs text-slate-500">Tambahkan stasiun baru atau ubah kata kunci pencarian.</p>
				</div>
			{/if}
		</div>
	</main>

	<!-- Modal Create / Edit Stasiun (Zero Reload) -->
	{#if modalOpen}
		<div
			class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4 overflow-y-auto"
			role="dialog"
			aria-modal="true"
			aria-label={modalMode === 'create' ? 'Tambah Stasiun' : 'Sunting Stasiun'}
		>
			<button
				type="button"
				class="fixed inset-0 cursor-default"
				aria-label="Tutup modal"
				onclick={closeModal}
			></button>

			<div class="relative z-10 w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
				<!-- Modal Header -->
				<div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
					<div>
						<h3 class="text-base font-extrabold text-slate-900">
							{modalMode === 'create' ? 'Tambah Stasiun Baru' : `Sunting Stasiun: ${formName || ''}`}
						</h3>
						<p class="text-xs text-slate-500">Perubahan langsung tersimpan tanpa muat ulang halaman</p>
					</div>
					<button
						type="button"
						onclick={closeModal}
						class="w-8 h-8 rounded-full bg-slate-200/70 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer transition"
						aria-label="Tutup"
					>
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
						</svg>
					</button>
				</div>

				<!-- Modal Form Body -->
				<form onsubmit={handleSaveModal} class="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
					{#if modalError}
						<div class="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold rounded-xl p-3.5">
							{modalError}
						</div>
					{/if}

					<div class="grid grid-cols-1 sm:grid-cols-4 gap-4">
						<div class="sm:col-span-3 flex flex-col gap-1">
							<label for="m-name" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
								Nama Stasiun <span class="text-rose-500">*</span>
							</label>
							<input
								id="m-name"
								bind:value={formName}
								placeholder="Contoh: Radio Rodja Bogor"
								required
								class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border {fieldErrors.name ? 'border-rose-400' : 'border-slate-200'} rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
							/>
							{#if fieldErrors.name}
								<span class="text-xs text-rose-600 font-semibold">{fieldErrors.name}</span>
							{/if}
						</div>

						<div class="flex flex-col gap-1">
							<label for="m-order" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
								No. Urut
							</label>
							<input
								id="m-order"
								type="number"
								min="1"
								bind:value={formSortOrder}
								class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
							/>
						</div>
					</div>

					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div class="flex flex-col gap-1">
							<label for="m-city" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Kota</label>
							<input
								id="m-city"
								bind:value={formCity}
								placeholder="Contoh: Cileungsi, Bogor"
								class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
							/>
						</div>

						<div class="flex flex-col gap-1">
							<label for="m-freq" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Frekuensi</label>
							<input
								id="m-freq"
								bind:value={formFrequencyLabel}
								placeholder="Contoh: 756 AM / 100.1 FM"
								class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
							/>
						</div>
					</div>

					<div class="flex flex-col gap-1">
						<label for="m-stream" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">URL Stream Audio</label>
						<input
							id="m-stream"
							bind:value={formStreamUrl}
							placeholder="https://..."
							class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border {fieldErrors.streamUrl ? 'border-rose-400' : 'border-slate-200'} rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
						/>
						{#if fieldErrors.streamUrl}
							<span class="text-xs text-rose-600 font-semibold">{fieldErrors.streamUrl}</span>
						{/if}
					</div>

					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div class="flex flex-col gap-1">
							<label for="m-web" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Situs Web Resmi</label>
							<input
								id="m-web"
								bind:value={formWebsiteUrl}
								placeholder="https://..."
								class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border {fieldErrors.websiteUrl ? 'border-rose-400' : 'border-slate-200'} rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
							/>
							{#if fieldErrors.websiteUrl}
								<span class="text-xs text-rose-600 font-semibold">{fieldErrors.websiteUrl}</span>
							{/if}
						</div>

						<div class="flex flex-col gap-1">
							<label for="m-tags" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Tag Kategori (Koma)</label>
							<input
								id="m-tags"
								bind:value={formTags}
								placeholder="kajian, murottal, sunnah"
								class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
							/>
						</div>
					</div>

					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div class="flex flex-col gap-1">
							<label for="m-status" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Status Izin</label>
							<select
								id="m-status"
								value={formStatus}
								onchange={(e) => handleStatusChange((e.currentTarget as HTMLSelectElement).value)}
								class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
							>
								<option value="PENDING_REVIEW">Perlu Tinjauan</option>
								<option value="PENDING_PERMISSION">Menunggu Izin</option>
								<option value="APPROVED_PUBLIC">Disetujui Publik</option>
								<option value="APPROVED_PRIVATE">Disetujui Privat</option>
								<option value="REJECTED">Ditolak</option>
							</select>
						</div>

						<div class="flex flex-col gap-1">
							<label for="m-vis" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Visibilitas</label>
							<select
								id="m-vis"
								bind:value={formVisibility}
								class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
							>
								<option value="PUBLIC">Publik (Tampil di Beranda)</option>
								<option value="PRIVATE">Privat (Sembunyikan)</option>
							</select>
						</div>
					</div>

					<div class="flex flex-col gap-1">
						<label for="m-note" class="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Catatan Internal Admin</label>
						<textarea
							id="m-note"
							rows="2"
							bind:value={formPermissionNote}
							placeholder="Catatan verifikasi/izin stasiun (hanya terlihat oleh admin)"
							class="w-full px-3.5 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
						></textarea>
					</div>

					<!-- Modal Footer -->
					<div class="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
						<div>
							{#if modalMode === 'edit'}
								<button
									type="button"
									disabled={deletingModal || savingModal}
									onclick={handleDeleteModal}
									class="px-4 py-2 text-xs font-bold rounded-xl transition cursor-pointer
										{confirmDeleteStep
											? 'bg-rose-600 text-white hover:bg-rose-700'
											: 'bg-rose-50 text-rose-600 hover:bg-rose-100'}"
								>
									{deletingModal ? 'Menghapus...' : confirmDeleteStep ? 'Klik Lagi: Yakin Hapus?' : 'Hapus Stasiun'}
								</button>
							{/if}
						</div>

						<div class="flex items-center gap-2.5 ml-auto">
							<button
								type="button"
								onclick={closeModal}
								disabled={savingModal || deletingModal}
								class="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
							>
								Batal
							</button>
							<button
								type="submit"
								disabled={savingModal || deletingModal}
								class="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md shadow-emerald-500/15 transition cursor-pointer disabled:opacity-50"
							>
								{savingModal ? 'Menyimpan...' : modalMode === 'create' ? 'Tambah Stasiun' : 'Simpan Perubahan'}
							</button>
						</div>
					</div>
				</form>
			</div>
		</div>
	{/if}

	<!-- Footer -->
	<footer class="bg-white border-t border-slate-200 mt-auto py-6">
		<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-400">
			<p>&copy; {new Date().getFullYear()} Radio Salaf Directory. Portal Dashboard Admin.</p>
		</div>
	</footer>
</div>

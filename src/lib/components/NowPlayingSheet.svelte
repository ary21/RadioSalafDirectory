<script lang="ts">
	import { player } from '$lib/stores/player.svelte';
	import { bgStore } from '$lib/stores/background.svelte';

	function close() {
		player.expanded = false;
	}
</script>

{#if player.expanded && player.currentStation}
	{@const station = player.currentStation}
	<div
		class="fixed inset-0 z-50 flex flex-col justify-between bg-[#070d0b] text-white overflow-hidden"
		role="dialog"
		aria-modal="true"
		aria-label="Pemutar Radio"
	>
		<!-- Blurred ambient background matching active wallpaper -->
		<div class="absolute inset-0 pointer-events-none">
			<img
				src={bgStore.activeUrl}
				alt=""
				class="w-full h-full object-cover scale-110 blur-xl opacity-35"
			/>
			<div class="absolute inset-0 bg-gradient-to-b from-black/65 via-[#070d0b]/80 to-[#070d0b]"></div>
		</div>

		<!-- Top Bar -->
		<div class="relative z-10 flex items-center justify-between px-5 pt-safe pb-3">
			<button
				type="button"
				onclick={close}
				class="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white transition cursor-pointer"
				aria-label="Tutup tampilan penuh"
			>
				<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
					<path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
				</svg>
			</button>

			<div class="text-center">
				<span class="text-[11px] uppercase tracking-widest {player.status === 'error' ? 'text-rose-300' : 'text-emerald-300/90'} font-bold block">
					{player.status === 'playing'
						? 'Sedang Diputar • Live'
						: player.status === 'loading'
							? 'Menghubungkan...'
							: player.status === 'paused'
								? 'Siaran Dihentikan'
								: player.status === 'error'
									? 'Gangguan Stream'
									: 'Siap Diputar'}
				</span>
				{#if station.frequencyLabel}
					<span class="text-xs text-white/60">{station.frequencyLabel}</span>
				{/if}
			</div>

			{#if station.websiteUrl}
				<a
					href={station.websiteUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white/85 transition"
					aria-label="Buka situs resmi radio"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
					</svg>
				</a>
			{:else}
				<div class="w-10 h-10"></div>
			{/if}
		</div>

		<!-- Center Artwork & Station Info -->
		<div class="relative z-10 flex-1 flex flex-col items-center justify-center px-6">
			<div class="relative mb-8 flex items-center justify-center">
				{#if player.isPlaying}
					<span class="absolute -inset-4 rounded-[2.25rem] bg-[#52B788]/20 blur-2xl animate-pulse"></span>
				{/if}
				<div
					class="relative w-52 h-52 sm:w-60 sm:h-60 rounded-[2rem] bg-gradient-to-br from-emerald-900/60 via-[#0e1e18]/90 to-black/90 border border-white/15 shadow-2xl flex flex-col items-center justify-center p-6"
				>
					<div class="relative">
						{#if player.isLoading}
							<span class="absolute -inset-2 rounded-3xl border-2 border-[#52B788]/60 border-t-transparent animate-spin"></span>
						{/if}
						<img
							src="/icons/icon.svg"
							alt={station.name}
							class="w-24 h-24 rounded-2xl shadow-lg {player.isPlaying ? 'scale-105' : 'opacity-90'} transition-transform duration-500"
						/>
					</div>

					<!-- Equalizer Indicator -->
					<div class="mt-5 flex items-end gap-1.5 h-5" aria-hidden="true">
						{#if player.isPlaying}
							<span class="w-1.5 h-4 rounded-full bg-[#52B788] eq-bar eq-bar-1"></span>
							<span class="w-1.5 h-5 rounded-full bg-[#52B788] eq-bar eq-bar-2"></span>
							<span class="w-1.5 h-3.5 rounded-full bg-[#52B788] eq-bar eq-bar-3"></span>
							<span class="w-1.5 h-5 rounded-full bg-[#52B788] eq-bar eq-bar-4"></span>
						{:else}
							<span class="text-[11px] font-medium text-white/45 tracking-wider uppercase">
								{player.isLoading ? 'Memuat Stream...' : player.status === 'error' ? 'Offline' : 'Siap Diputar'}
							</span>
						{/if}
					</div>
				</div>
			</div>

			<h2 class="text-2xl font-extrabold text-white text-center leading-snug max-w-sm">
				{station.name}
			</h2>
			<p class="text-sm text-emerald-300/85 font-medium mt-1.5 text-center">
				{[station.city, station.frequencyLabel].filter(Boolean).join(' • ') || 'Streaming Dakwah Sunnah'}
			</p>

			{#if station.tags}
				<div class="flex flex-wrap items-center justify-center gap-1.5 mt-3 max-w-xs">
					{#each station.tags.split(',').slice(0, 4) as rawTag}
						{#if rawTag.trim()}
							<span class="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-white/75">
								#{rawTag.trim()}
							</span>
						{/if}
					{/each}
				</div>
			{/if}

			{#if player.errorMessage}
				<p class="mt-3 text-xs text-rose-300 bg-rose-500/15 border border-rose-400/25 px-3 py-1.5 rounded-xl">
					{player.errorMessage}
				</p>
			{/if}
		</div>

		<!-- Transport & Volume Controls -->
		<div class="relative z-10 px-7 pb-safe pt-2 max-w-md w-full mx-auto">
			<div class="flex items-center justify-center gap-7 mb-7">
				<button
					type="button"
					onclick={() => player.prevStation()}
					class="w-12 h-12 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white active:scale-95 transition cursor-pointer"
					aria-label="Stasiun sebelumnya"
				>
					<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
						<path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
					</svg>
				</button>

				<button
					type="button"
					onclick={() => player.togglePlay()}
					class="w-18 h-18 rounded-full bg-gradient-to-tr from-[#2D8A60] to-[#52B788] text-white flex items-center justify-center shadow-xl shadow-emerald-500/35 hover:brightness-110 active:scale-95 transition cursor-pointer"
					aria-label={player.isPlaying ? 'Jeda radio' : 'Putar radio'}
				>
					{#if player.isLoading}
						<svg class="w-7 h-7 animate-spin" fill="none" viewBox="0 0 24 24">
							<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3"></circle>
							<path class="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
						</svg>
					{:else if player.isPlaying}
						<svg class="w-8 h-8" fill="currentColor" viewBox="0 0 24 24">
							<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
						</svg>
					{:else}
						<svg class="w-8 h-8 translate-x-0.5" fill="currentColor" viewBox="0 0 24 24">
							<path d="M8 5v14l11-7z" />
						</svg>
					{/if}
				</button>

				<button
					type="button"
					onclick={() => player.nextStation()}
					class="w-12 h-12 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white active:scale-95 transition cursor-pointer"
					aria-label="Stasiun berikutnya"
				>
					<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
						<path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
					</svg>
				</button>
			</div>

			<!-- Volume Row -->
			<div class="flex items-center gap-3 bg-white/[0.06] rounded-2xl px-4 py-2.5 border border-white/10 mb-3">
				<button
					type="button"
					onclick={() => player.toggleMute()}
					class="text-white/70 hover:text-white transition cursor-pointer"
					aria-label={player.muted ? 'Nyalakan suara' : 'Bisukan suara'}
				>
					{#if player.muted || player.volume === 0}
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
						</svg>
					{:else}
						<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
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
{/if}

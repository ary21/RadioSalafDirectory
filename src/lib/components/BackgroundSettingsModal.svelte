<script lang="ts">
	import { BACKGROUND_PRESETS, bgStore } from '$lib/stores/background.svelte';

	let fileInput = $state<HTMLInputElement | null>(null);

	function handleFileChange(e: Event) {
		const target = e.currentTarget as HTMLInputElement;
		const file = target.files?.[0];
		if (file) {
			bgStore.uploadCustom(file);
		}
		target.value = '';
	}

	function close() {
		bgStore.modalOpen = false;
	}
</script>

{#if bgStore.modalOpen}
	<div
		class="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
		role="dialog"
		aria-modal="true"
		aria-label="Pengaturan Background"
	>
		<!-- Backdrop click -->
		<button
			type="button"
			class="fixed inset-0 cursor-default"
			aria-label="Tutup modal"
			onclick={close}
		></button>

		<div
			class="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#0d1714]/95 border border-white/12 p-5 sm:p-6 text-white shadow-2xl pb-safe"
		>
			<!-- Drag handle on mobile -->
			<div class="w-10 h-1 rounded-full bg-white/20 mx-auto mb-4 sm:hidden"></div>

			<div class="flex items-center justify-between mb-4">
				<div>
					<h3 class="text-base font-bold tracking-tight text-white">Tampilan Background</h3>
					<p class="text-xs text-white/60">Pilih tema bawaan atau gunakan gambar sendiri</p>
				</div>
				<button
					type="button"
					onclick={close}
					class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white/70 hover:text-white transition cursor-pointer"
					aria-label="Tutup"
				>
					<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
					</svg>
				</button>
			</div>

			<!-- 3 Built-in Presets -->
			<div class="mb-5">
				<span class="block text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80 mb-2.5">
					Pilihan Bawaan
				</span>
				<div class="grid grid-cols-3 gap-2.5">
					{#each BACKGROUND_PRESETS as preset (preset.id)}
						{@const active = bgStore.selectedId === preset.id}
						<button
							type="button"
							onclick={() => bgStore.selectPreset(preset.id)}
							class="group relative overflow-hidden rounded-2xl aspect-[3/4] border-2 transition-all cursor-pointer text-left
								{active
									? 'border-[#52B788] ring-2 ring-[#52B788]/35 scale-[1.01]'
									: 'border-white/10 hover:border-white/30'}"
						>
							<img
								src={preset.url}
								alt={preset.label}
								class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
								loading="lazy"
							/>
							<div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent"></div>

							{#if active}
								<div class="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#52B788] text-[#07120d] flex items-center justify-center shadow">
									<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24">
										<path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
									</svg>
								</div>
							{/if}

							<div class="absolute bottom-2 left-2 right-2">
								<div class="text-xs font-bold text-white leading-tight">{preset.label}</div>
								<div class="text-[10px] text-white/65 truncate">{preset.id === 'makkah' ? 'Default' : preset.subtitle}</div>
							</div>
						</button>
					{/each}
				</div>
			</div>

			<!-- Custom Frontend-only Upload -->
			<div class="mb-5">
				<div class="flex items-center justify-between mb-2">
					<span class="text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
						Gambar Sendiri (Lokal)
					</span>
					<span class="text-[10px] text-white/45">Tanpa kirim ke server</span>
				</div>

				<input
					bind:this={fileInput}
					type="file"
					accept="image/*"
					class="hidden"
					onchange={handleFileChange}
				/>

				{#if bgStore.customUrl}
					{@const customActive = bgStore.selectedId === 'custom'}
					<div
						class="flex items-center gap-3 p-2.5 rounded-2xl border transition-all
							{customActive ? 'border-[#52B788] bg-emerald-950/35' : 'border-white/12 bg-white/5'}"
					>
						<button
							type="button"
							onclick={() => bgStore.selectPreset('custom')}
							class="relative w-14 h-16 rounded-xl overflow-hidden shrink-0 border border-white/15 cursor-pointer"
						>
							<img src={bgStore.customUrl} alt="Custom background" class="w-full h-full object-cover" />
						</button>
						<div class="flex-1 min-w-0">
							<button
								type="button"
								onclick={() => bgStore.selectPreset('custom')}
								class="text-left block w-full cursor-pointer"
							>
								<div class="text-xs font-bold text-white flex items-center gap-1.5">
									Foto Perangkat Anda
									{#if customActive}
										<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-[#52B788]/20 text-[#52B788]">Aktif</span>
									{/if}
								</div>
								<div class="text-[11px] text-white/55 truncate mt-0.5">Tersimpan di browser perangkat ini</div>
							</button>
							<div class="flex items-center gap-2 mt-2">
								<button
									type="button"
									onclick={() => fileInput?.click()}
									class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white transition cursor-pointer"
								>
									Ganti Foto
								</button>
								<button
									type="button"
									onclick={() => bgStore.removeCustom()}
									class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 transition cursor-pointer"
								>
									Hapus
								</button>
							</div>
						</div>
					</div>
				{:else}
					<button
						type="button"
						disabled={bgStore.uploading}
						onclick={() => fileInput?.click()}
						class="w-full py-3.5 px-4 rounded-2xl border border-dashed border-white/20 hover:border-[#52B788]/70 bg-white/[0.04] hover:bg-white/[0.08] flex items-center justify-center gap-2.5 text-xs font-semibold text-white/85 transition cursor-pointer disabled:opacity-50"
					>
						<svg class="w-4 h-4 text-[#52B788]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
						</svg>
						<span>{bgStore.uploading ? 'Memproses gambar...' : 'Upload Background Sendiri'}</span>
					</button>
				{/if}

				{#if bgStore.uploadError}
					<p class="text-xs text-rose-400 mt-1.5">{bgStore.uploadError}</p>
				{/if}
			</div>

			<!-- Overlay Darkness Slider -->
			<div class="pt-3 border-t border-white/10">
				<div class="flex items-center justify-between text-xs mb-1.5">
					<span class="text-white/75 font-medium">Gelap Latar (Kontras Teks)</span>
					<span class="text-emerald-300 font-semibold">{Math.round(bgStore.dim * 100)}%</span>
				</div>
				<input
					type="range"
					min="0.35"
					max="0.9"
					step="0.05"
					value={bgStore.dim}
					oninput={(e) => bgStore.setDim(parseFloat((e.currentTarget as HTMLInputElement).value))}
					class="w-full accent-[#52B788] cursor-pointer"
				/>
			</div>
		</div>
	</div>
{/if}

<script lang="ts">
	import { slide } from 'svelte/transition';
	import { player } from '$lib/stores/player.svelte';

	let {
		bars = 28,
		height = 42,
		compact = false
	}: {
		bars?: number;
		height?: number;
		compact?: boolean;
	} = $props();

	let canvasEl = $state<HTMLCanvasElement | null>(null);

	$effect(() => {
		if (!player.hasSound || !canvasEl) return;

		const canvas = canvasEl;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		const targetLevels = new Float32Array(bars);
		const smoothLevels = new Float32Array(bars);
		let rafId = 0;

		const render = (now: number) => {
			const dpr = window.devicePixelRatio || 1;
			const rect = canvas.getBoundingClientRect();
			const w = Math.max(1, rect.width);
			const h = Math.max(1, rect.height);

			if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
				canvas.width = Math.round(w * dpr);
				canvas.height = Math.round(h * dpr);
			}

			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, w, h);

			player.sampleWaveBars(targetLevels, now);

			const gap = compact ? 2 : 3;
			const barWidth = Math.max(2, (w - gap * (bars - 1)) / bars);
			const radius = Math.min(barWidth / 2, 3);

			const grad = ctx.createLinearGradient(0, h, 0, 0);
			grad.addColorStop(0, 'rgba(45, 138, 96, 0.75)');
			grad.addColorStop(0.55, '#52B788');
			grad.addColorStop(1, '#B7E4C7');
			ctx.fillStyle = grad;

			const centerY = h / 2;

			for (let i = 0; i < bars; i++) {
				const target = targetLevels[i];
				// Fast attack, smooth decay for natural audio meter feel
				const speed = target > smoothLevels[i] ? 0.36 : 0.16;
				smoothLevels[i] += (target - smoothLevels[i]) * speed;

				const minBarH = compact ? 3 : 4;
				const barH = Math.max(minBarH, smoothLevels[i] * (h - 2));
				const x = i * (barWidth + gap);
				const y = centerY - barH / 2;

				ctx.beginPath();
				ctx.roundRect(x, y, barWidth, barH, radius);
				ctx.fill();
			}

			rafId = requestAnimationFrame(render);
		};

		rafId = requestAnimationFrame(render);
		return () => cancelAnimationFrame(rafId);
	});
</script>

{#if player.hasSound}
	<div
		transition:slide={{ duration: 260 }}
		class="w-full flex items-center justify-center {compact ? 'pt-1 pb-1.5' : 'mt-5 mb-1'}"
		aria-hidden="true"
	>
		<canvas
			bind:this={canvasEl}
			class="w-full {compact ? 'max-w-[180px]' : 'max-w-[230px]'}"
			style="height: {height}px;"
		></canvas>
	</div>
{/if}

<script lang="ts">
	import { onMount } from 'svelte';
	import { bgStore } from '$lib/stores/background.svelte';

	let birdCanvas = $state<HTMLCanvasElement | null>(null);

	interface SkyBird {
		x: number;
		baseYRatio: number;
		speed: number;
		scale: number;
		phase: number;
		flapSpeed: number;
		cycleOffset: number;
		waveAmp: number;
		waveFreq: number;
		opacity: number;
	}

	// Cloud cluster definitions inside one seamless tile (rendered twice side-by-side for endless loop)
	const highClouds = [
		{ left: '4%', top: '12%', w: 260, h: 44, op: 0.42 },
		{ left: '31%', top: '6%', w: 320, h: 50, op: 0.36 },
		{ left: '62%', top: '15%', w: 280, h: 42, op: 0.4 },
		{ left: '84%', top: '8%', w: 230, h: 38, op: 0.34 }
	];

	const midClouds = [
		{ left: '8%', top: '24%', w: 310, h: 78, op: 0.56 },
		{ left: '44%', top: '18%', w: 370, h: 90, op: 0.52 },
		{ left: '76%', top: '26%', w: 290, h: 74, op: 0.5 }
	];

	const lowWisps = [
		{ left: '18%', top: '38%', w: 280, h: 54, op: 0.32 },
		{ left: '56%', top: '34%', w: 340, h: 60, op: 0.28 },
		{ left: '88%', top: '40%', w: 250, h: 48, op: 0.3 }
	];

	onMount(() => {
		let rafId = 0;
		let running = true;
		let lastTime = performance.now();

		const birds: SkyBird[] = [
			// Flock 1 (mid-sky doves)
			{ x: 0.12, baseYRatio: 0.24, speed: 24, scale: 1.0, phase: 0.2, flapSpeed: 7.2, cycleOffset: 0.0, waveAmp: 7, waveFreq: 0.6, opacity: 0.62 },
			{ x: 0.09, baseYRatio: 0.265, speed: 24.4, scale: 0.88, phase: 1.4, flapSpeed: 7.5, cycleOffset: 0.5, waveAmp: 6, waveFreq: 0.62, opacity: 0.56 },
			{ x: 0.065, baseYRatio: 0.225, speed: 23.8, scale: 0.82, phase: 2.7, flapSpeed: 7.8, cycleOffset: 1.1, waveAmp: 6, waveFreq: 0.58, opacity: 0.52 },
			{ x: 0.04, baseYRatio: 0.28, speed: 24.1, scale: 0.76, phase: 0.9, flapSpeed: 7.4, cycleOffset: 1.6, waveAmp: 5, waveFreq: 0.6, opacity: 0.48 },
			// Flock 2 (higher distant flock)
			{ x: 0.58, baseYRatio: 0.15, speed: 17.5, scale: 0.66, phase: 0.6, flapSpeed: 6.8, cycleOffset: 2.2, waveAmp: 5, waveFreq: 0.48, opacity: 0.46 },
			{ x: 0.555, baseYRatio: 0.17, speed: 17.8, scale: 0.6, phase: 2.1, flapSpeed: 7.1, cycleOffset: 2.8, waveAmp: 4, waveFreq: 0.5, opacity: 0.42 },
			{ x: 0.535, baseYRatio: 0.14, speed: 17.3, scale: 0.56, phase: 3.3, flapSpeed: 7.3, cycleOffset: 3.1, waveAmp: 4, waveFreq: 0.46, opacity: 0.38 },
			// Solo gliders
			{ x: 0.82, baseYRatio: 0.31, speed: 29, scale: 1.12, phase: 1.8, flapSpeed: 6.4, cycleOffset: 0.8, waveAmp: 9, waveFreq: 0.52, opacity: 0.64 },
			{ x: 0.36, baseYRatio: 0.11, speed: 14.5, scale: 0.52, phase: 4.0, flapSpeed: 6.5, cycleOffset: 1.9, waveAmp: 3.5, waveFreq: 0.42, opacity: 0.36 }
		];

		let width = 0;
		let height = 0;
		let initializedPositions = false;

		function resizeCanvas() {
			if (!birdCanvas || typeof window === 'undefined') return;
			const dpr = Math.min(2, window.devicePixelRatio || 1);
			const rect = birdCanvas.getBoundingClientRect();
			width = Math.max(320, rect.width || window.innerWidth);
			height = Math.max(180, rect.height || window.innerHeight * 0.5);
			birdCanvas.width = Math.round(width * dpr);
			birdCanvas.height = Math.round(height * dpr);
			const ctx = birdCanvas.getContext('2d');
			if (ctx) {
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			}
			if (!initializedPositions) {
				for (const b of birds) {
					b.x = b.x * width;
				}
				initializedPositions = true;
			}
		}

		function drawBird(
			ctx: CanvasRenderingContext2D,
			x: number,
			y: number,
			scale: number,
			wingLift: number,
			tilt: number,
			opacity: number
		) {
			const span = 8.5 * scale;
			ctx.save();
			ctx.translate(x, y);
			ctx.rotate(tilt);

			ctx.strokeStyle = `rgba(24, 42, 56, ${opacity})`;
			ctx.lineWidth = Math.max(1.05, 1.45 * scale);
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';

			const midLift = -span * 0.34 - wingLift * span * 0.42;
			const tipLift = -wingLift * span * 0.72 + span * 0.08;

			ctx.beginPath();
			// Left wing (curved gull/dove arch)
			ctx.moveTo(-span, tipLift);
			ctx.quadraticCurveTo(-span * 0.48, midLift, 0, 0);
			// Right wing
			ctx.quadraticCurveTo(span * 0.48, midLift, span, tipLift);
			ctx.stroke();

			ctx.restore();
		}

		function tick(now: number) {
			if (!running) return;

			if (document.hidden || !bgStore.skyAnimation) {
				lastTime = now;
				rafId = requestAnimationFrame(tick);
				return;
			}

			const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
			lastTime = now;

			const ctx = birdCanvas?.getContext('2d');
			if (ctx && width > 0 && height > 0) {
				ctx.clearRect(0, 0, width, height);
				const tSec = now * 0.001;

				for (const b of birds) {
					b.x += b.speed * dt;
					if (b.x > width + 36) {
						b.x = -36 - Math.random() * 45;
					}

					// Alternate naturally between active wing-flapping bursts and peaceful thermal gliding
					const cycle = (tSec + b.cycleOffset) % 4.6;
					let flapStrength = 1;
					if (cycle > 2.1 && cycle < 4.1) {
						// Smooth glide window
						const glideDist = Math.min(cycle - 2.1, 4.1 - cycle);
						flapStrength = Math.max(0.08, 1 - glideDist * 2.4);
					}

					b.phase += dt * b.flapSpeed * (0.35 + 0.65 * flapStrength);
					const wingLift = Math.sin(b.phase) * flapStrength + (1 - flapStrength) * 0.22;

					const waveY = Math.sin(tSec * b.waveFreq + b.cycleOffset) * b.waveAmp;
					const bobY = -wingLift * 1.6 * b.scale;
					const y = b.baseYRatio * height + waveY + bobY;
					const tilt = Math.cos(tSec * b.waveFreq + b.cycleOffset) * 0.06 - 0.03;

					drawBird(ctx, b.x, y, b.scale, wingLift, tilt, b.opacity);
				}
			}

			rafId = requestAnimationFrame(tick);
		}

		resizeCanvas();
		window.addEventListener('resize', resizeCanvas);
		rafId = requestAnimationFrame(tick);

		return () => {
			running = false;
			cancelAnimationFrame(rafId);
			window.removeEventListener('resize', resizeCanvas);
		};
	});
</script>

<div class="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#1b3a4b]">
	<!-- Base 16:9 Daytime Mosque Photograph: center slice on mobile, full panoramic on web -->
	<img
		src={bgStore.activeUrl}
		alt=""
		class="w-full h-full object-cover object-center lg:object-[50%_55%] transition-opacity duration-700 brightness-[1.03] saturate-[1.04]"
	/>

	<!-- Warm Daylight Sun Glow at Upper Sky -->
	<div
		class="absolute inset-0"
		style="background: radial-gradient(circle at 82% 8%, rgba(255, 251, 232, 0.28) 0%, rgba(255, 248, 220, 0.08) 32%, transparent 62%);"
	></div>

	<!-- Endless Animated Clouds & Flying Birds in the Upper Sky (above Mosque) -->
	{#if bgStore.skyAnimation}
		<div
			class="absolute inset-x-0 top-0 h-[46%] lg:h-[48%] overflow-hidden"
			style="-webkit-mask-image: linear-gradient(180deg, rgba(0,0,0,0.98) 0%, rgba(0,0,0,0.88) 65%, transparent 100%); mask-image: linear-gradient(180deg, rgba(0,0,0,0.98) 0%, rgba(0,0,0,0.88) 65%, transparent 100%);"
		>
			<!-- Layer 1: High Distant Cirrus Clouds (115s seamless loop) -->
			<div class="sky-marquee sky-marquee-slow">
				{#each [0, 1] as tileIdx (tileIdx)}
					<div class="sky-tile">
						{#each highClouds as c, i (i)}
							<div
								class="cloud-cluster"
								style="left: {c.left}; top: {c.top}; width: {c.w}px; height: {c.h}px; opacity: {c.op};"
							>
								<span class="cloud-puff" style="inset: 15% 10% 10% 10%;"></span>
								<span class="cloud-puff" style="left: 22%; top: 0%; width: 52%; height: 85%;"></span>
							</div>
						{/each}
					</div>
				{/each}
			</div>

			<!-- Layer 2: Mid-Sky Cumulus Clouds Above Minarets (74s seamless loop) -->
			<div class="sky-marquee sky-marquee-mid">
				{#each [0, 1] as tileIdx (tileIdx)}
					<div class="sky-tile">
						{#each midClouds as c, i (i)}
							<div
								class="cloud-cluster"
								style="left: {c.left}; top: {c.top}; width: {c.w}px; height: {c.h}px; opacity: {c.op};"
							>
								<span class="cloud-puff" style="left: 6%; bottom: 6%; width: 88%; height: 56%;"></span>
								<span class="cloud-puff" style="left: 18%; top: 12%; width: 42%; height: 74%;"></span>
								<span class="cloud-puff" style="left: 44%; top: 4%; width: 38%; height: 80%;"></span>
								<span class="cloud-puff" style="left: 64%; top: 24%; width: 28%; height: 58%;"></span>
							</div>
						{/each}
					</div>
				{/each}
			</div>

			<!-- Layer 3: Gentle Morning Breeze Wisps (52s seamless loop) -->
			<div class="sky-marquee sky-marquee-fast">
				{#each [0, 1] as tileIdx (tileIdx)}
					<div class="sky-tile">
						{#each lowWisps as c, i (i)}
							<div
								class="cloud-cluster"
								style="left: {c.left}; top: {c.top}; width: {c.w}px; height: {c.h}px; opacity: {c.op};"
							>
								<span class="cloud-puff" style="inset: 20% 8% 12% 8%;"></span>
								<span class="cloud-puff" style="left: 30%; top: 5%; width: 45%; height: 78%;"></span>
							</div>
						{/each}
					</div>
				{/each}
			</div>

			<!-- Canvas Layer: Small Flocks of Doves/Birds Gliding & Flapping Across Sky -->
			<canvas bind:this={birdCanvas} class="absolute inset-0 w-full h-full"></canvas>
		</div>
	{/if}

	<!-- Adjustable Soft Contrast Overlay (keeps daytime background bright while ensuring crisp white text) -->
	<div
		class="absolute inset-0 transition-colors duration-300"
		style="background: linear-gradient(180deg, rgba(6, 16, 14, {Math.min(0.85, bgStore.dim + 0.14)}) 0%, rgba(7, 18, 15, {Math.max(0.02, bgStore.dim * 0.65)}) 36%, rgba(7, 18, 15, {bgStore.dim}) 70%, rgba(6, 14, 11, {Math.min(0.92, bgStore.dim + 0.24)}) 100%);"
	></div>
</div>

<style>
	.sky-marquee {
		position: absolute;
		top: 0;
		left: 0;
		display: flex;
		width: 2800px;
		height: 100%;
		will-change: transform;
	}

	@media (min-width: 1024px) {
		.sky-marquee {
			width: 3600px;
		}
	}

	.sky-tile {
		position: relative;
		width: 50%;
		height: 100%;
		flex-shrink: 0;
	}

	.cloud-cluster {
		position: absolute;
		filter: blur(13px);
		transform: translateZ(0);
	}

	.cloud-puff {
		position: absolute;
		border-radius: 9999px;
		background: radial-gradient(
			ellipse at 50% 38%,
			rgba(255, 255, 255, 0.96) 0%,
			rgba(246, 251, 255, 0.72) 48%,
			rgba(225, 240, 252, 0) 100%
		);
	}

	/* Seamless left-to-right drift: starts at -50% and glides endlessly to 0% with zero jump */
	@keyframes skyDriftRight {
		0% {
			transform: translate3d(-50%, 0, 0);
		}
		100% {
			transform: translate3d(0%, 0, 0);
		}
	}

	.sky-marquee-slow {
		animation: skyDriftRight 118s linear infinite;
	}

	.sky-marquee-mid {
		animation: skyDriftRight 76s linear infinite;
	}

	.sky-marquee-fast {
		animation: skyDriftRight 52s linear infinite;
	}
</style>

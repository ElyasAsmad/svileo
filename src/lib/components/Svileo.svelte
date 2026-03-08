<script lang="ts">
	import { Spring } from 'svelte/motion';
	import { onMount, untrack, type Snippet, type Component } from 'svelte';
	import {
		BLUR_RATIO,
		DEFAULT_ROUNDNESS,
		HEADER_EXIT_MS,
		HEIGHT,
		MIN_EXPAND_RATIO,
		PILL_PADDING,
		SPRING_CONFIG,
		SWAP_COLLAPSE_MS,
		WIDTH
	} from '../constants';
	import ArrowRight from '../icons/ArrowRight.svelte';
	import Check from '../icons/Check.svelte';
	import CircleAlert from '../icons/CircleAlert.svelte';
	import LifeBuoy from '../icons/LifeBuoy.svelte';
	import LoaderCircle from '../icons/LoaderCircle.svelte';
	import XIcon from '../icons/XIcon.svelte';
	import type { SvileoButton, SvileoState, SvileoStyles } from '../types';

	type State = SvileoState;

	interface View {
		title?: string;
		description?: Snippet | string;
		toastState: State;
		icon?: Snippet | null;
		styles?: SvileoStyles;
		button?: SvileoButton;
		fill: string;
	}

	interface Props {
		id: string;
		fill?: string;
		state?: State;
		title?: string;
		description?: Snippet | string;
		position?: 'left' | 'center' | 'right';
		expand?: 'top' | 'bottom';
		className?: string;
		icon?: Snippet | null;
		styles?: SvileoStyles;
		button?: SvileoButton;
		roundness?: number;
		exiting?: boolean;
		autoExpandDelayMs?: number;
		autoCollapseDelayMs?: number;
		canExpand?: boolean;
		interruptKey?: string;
		refreshKey?: string;
		onMouseEnter?: (e: MouseEvent) => void;
		onMouseLeave?: (e: MouseEvent) => void;
		onDismiss?: () => void;
	}

	let {
		id,
		fill = '#FFFFFF',
		state: toastType = 'success',
		title = toastType,
		description,
		position = 'left',
		expand = 'bottom',
		className,
		icon,
		styles,
		button,
		roundness,
		exiting = false,
		autoExpandDelayMs,
		autoCollapseDelayMs,
		canExpand,
		interruptKey,
		refreshKey,
		onMouseEnter,
		onMouseLeave,
		onDismiss
	}: Props = $props();

	/* ---------------------------------- Icons --------------------------------- */

	const STATE_ICON: Record<State, Component> = {
		success: Check,
		loading: LoaderCircle,
		error: XIcon,
		warning: CircleAlert,
		info: LifeBuoy,
		action: ArrowRight
	};

	/* ------------------------------- State ------------------------------------ */

	let view: View = $state({
		title: untrack(() => title),
		description: untrack(() => description),
		toastState: untrack(() => toastType),
		icon: untrack(() => icon),
		styles: untrack(() => styles),
		button: untrack(() => button),
		fill: untrack(() => fill)
	});

	let applied: string | undefined = $state(untrack(() => refreshKey));
	let isExpanded = $state(false);
	let ready = $state(false);
	let pillWidth = $state(0);
	let contentHeight = $state(0);

	let hasDesc = $derived(Boolean(view.description) || Boolean(view.button));
	let isLoading = $derived(view.toastState === 'loading');
	let open = $derived(hasDesc && isExpanded && !isLoading && applied === refreshKey);
	let allowExpand = $derived(
		isLoading ? false : (canExpand ?? (!interruptKey || interruptKey === id))
	);

	let headerKey = $derived(`${view.toastState}-${view.title}`);
	let filterId = $derived(`svileo-gooey-${id}`);
	let resolvedRoundness = $derived(Math.max(0, roundness ?? DEFAULT_ROUNDNESS));
	let blur = $derived(resolvedRoundness * BLUR_RATIO);

	/* ------------------------------- Refs ------------------------------------- */

	let buttonEl: HTMLButtonElement | undefined = $state();
	let headerEl: HTMLDivElement | undefined = $state();
	let innerEl: HTMLDivElement | undefined = $state();
	let contentEl: HTMLDivElement | undefined = $state();

	let headerExitTimer: number | null = null;
	let autoExpandTimer: number | null = null;
	let autoCollapseTimer: number | null = null;
	let swapTimer: number | null = null;
	let lastRefreshKey: string | undefined = untrack(() => refreshKey);
	let pending: { key?: string; payload: View } | null = null;
	let headerPad: number | null = null;

	/* ----------------------------- Header Layers ----------------------------- */

	let headerLayer: {
		current: { key: string; view: View };
		prev: { key: string; view: View } | null;
	} = $state({
		current: { key: untrack(() => headerKey), view: untrack(() => view) },
		prev: null
	});

	/* ----------------------------- Spring Stores ----------------------------- */

	const pillSpring = new Spring({ x: 0, width: HEIGHT, height: HEIGHT }, SPRING_CONFIG);
	const bodySpring = new Spring({ height: 0, opacity: 0 }, SPRING_CONFIG);

	/* ------------------------------ Measurements ----------------------------- */

	function measurePillWidth() {
		if (!innerEl || !headerEl) return;
		if (headerPad === null) {
			const cs = getComputedStyle(headerEl);
			headerPad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
		}
		const w = innerEl.scrollWidth + headerPad + PILL_PADDING;
		if (w > PILL_PADDING && w !== pillWidth) {
			pillWidth = w;
		}
	}

	function measureContentHeight() {
		if (!hasDesc || !contentEl) {
			contentHeight = 0;
			return;
		}
		const h = contentEl.scrollHeight;
		if (h !== contentHeight) {
			contentHeight = h;
		}
	}

	/* ------------------------------ Derived Values --------------------------- */

	let minExpanded = $derived(HEIGHT * MIN_EXPAND_RATIO);
	let rawExpanded = $derived(hasDesc ? Math.max(minExpanded, HEIGHT + contentHeight) : minExpanded);

	let frozenExpanded = $state(HEIGHT * MIN_EXPAND_RATIO);
	$effect(() => {
		if (open) {
			frozenExpanded = rawExpanded;
		}
	});

	let expanded = $derived(open ? rawExpanded : frozenExpanded);
	let svgHeight = $derived(hasDesc ? Math.max(expanded, minExpanded) : HEIGHT);
	let expandedContent = $derived(Math.max(0, expanded - HEIGHT));
	let resolvedPillWidth = $derived(Math.max(pillWidth || HEIGHT, HEIGHT));
	let pillHeight = $derived(HEIGHT + blur * 3);

	let pillX = $derived(
		position === 'right'
			? WIDTH - resolvedPillWidth
			: position === 'center'
				? (WIDTH - resolvedPillWidth) / 2
				: 0
	);

	let viewBox = $derived(`0 0 ${WIDTH} ${svgHeight}`);

	/* ----------------------------- Update springs ---------------------------- */

	$effect(() => {
		if (!ready) {
			pillSpring.set(
				{
					x: pillX,
					width: resolvedPillWidth,
					height: open ? pillHeight : HEIGHT
				},
				{ hard: true }
			);
		} else {
			pillSpring.set({
				x: pillX,
				width: resolvedPillWidth,
				height: open ? pillHeight : HEIGHT
			});
		}
	});

	$effect(() => {
		bodySpring.set(open ? { height: expandedContent, opacity: 1 } : { height: 0, opacity: 0 });
	});

	/* ----------------------------- Root style -------------------------------- */

	let rootStyle = $derived(
		`--_h: ${open ? expanded : HEIGHT}px; --_pw: ${resolvedPillWidth}px; --_px: ${pillX}px; --_ht: translateY(${open ? (expand === 'bottom' ? 3 : -3) : 0}px) scale(${open ? 0.9 : 1}); --_co: ${open ? 1 : 0};`
	);

	/* ----------------------------- Lifecycle --------------------------------- */

	onMount(() => {
		requestAnimationFrame(() => {
			ready = true;
		});

		// Setup ResizeObservers
		const pillRo = new ResizeObserver(() => {
			requestAnimationFrame(measurePillWidth);
		});

		const contentRo = new ResizeObserver(() => {
			requestAnimationFrame(measureContentHeight);
		});

		if (innerEl) {
			pillRo.observe(innerEl);
			measurePillWidth();
		}

		if (contentEl) {
			contentRo.observe(contentEl);
			measureContentHeight();
		}

		return () => {
			pillRo.disconnect();
			contentRo.disconnect();
			if (headerExitTimer) clearTimeout(headerExitTimer);
			if (autoExpandTimer) clearTimeout(autoExpandTimer);
			if (autoCollapseTimer) clearTimeout(autoCollapseTimer);
			if (swapTimer) clearTimeout(swapTimer);
		};
	});

	/* ----------------------------- Header layer updates ---------------------- */

	$effect(() => {
		const hk = headerKey;
		const v = view;
		if (headerLayer.current.key === hk) {
			if (headerLayer.current.view !== v) {
				headerLayer = { ...headerLayer, current: { key: hk, view: v } };
			}
		} else {
			headerLayer = {
				prev: headerLayer.current,
				current: { key: hk, view: v }
			};
		}
	});

	$effect(() => {
		if (!headerLayer.prev) return;
		if (headerExitTimer) clearTimeout(headerExitTimer);
		headerExitTimer = window.setTimeout(() => {
			headerExitTimer = null;
			headerLayer = { ...headerLayer, prev: null };
		}, HEADER_EXIT_MS);
	});

	/* ----------------------------- Re-measure on header change --------------- */

	$effect(() => {
		// Depend on the header layer key to trigger re-measure
		void headerLayer.current.key;
		requestAnimationFrame(measurePillWidth);
	});

	/* ----------------------------- Re-measure on description change ---------- */

	$effect(() => {
		void view.description;
		requestAnimationFrame(measureContentHeight);
	});

	/* ----------------------------- Sync fill --------------------------------- */

	$effect(() => {
		if (view.fill !== fill) {
			view = { ...view, fill };
		}
	});

	/* ----------------------------- Refresh logic ----------------------------- */

	$effect(() => {
		const next: View = {
			title,
			description,
			toastState: toastType,
			icon,
			styles,
			button,
			fill
		};

		if (refreshKey === undefined) {
			view = next;
			applied = undefined;
			pending = null;
			lastRefreshKey = refreshKey;
			return;
		}

		if (lastRefreshKey === refreshKey) return;
		lastRefreshKey = refreshKey;

		if (swapTimer) {
			clearTimeout(swapTimer);
			swapTimer = null;
		}

		if (open) {
			pending = { key: refreshKey, payload: next };
			isExpanded = false;
			swapTimer = window.setTimeout(() => {
				swapTimer = null;
				if (!pending) return;
				view = pending.payload;
				applied = pending.key;
				pending = null;
			}, SWAP_COLLAPSE_MS);
		} else {
			pending = null;
			view = next;
			applied = refreshKey;
			isExpanded = false;
		}
	});

	/* ----------------------------- Auto expand/collapse ---------------------- */

	$effect(() => {
		if (autoExpandTimer) clearTimeout(autoExpandTimer);
		if (autoCollapseTimer) clearTimeout(autoCollapseTimer);

		if (!hasDesc) return;

		if (exiting || !allowExpand) {
			isExpanded = false;
			return;
		}

		if (autoExpandDelayMs == null && autoCollapseDelayMs == null) return;

		const expandDelay = autoExpandDelayMs ?? 0;
		const collapseDelay = autoCollapseDelayMs ?? 0;

		if (expandDelay > 0) {
			autoExpandTimer = window.setTimeout(() => (isExpanded = true), expandDelay);
		} else {
			isExpanded = true;
		}

		if (collapseDelay > 0) {
			autoCollapseTimer = window.setTimeout(() => (isExpanded = false), collapseDelay);
		}

		return () => {
			if (autoExpandTimer) clearTimeout(autoExpandTimer);
			if (autoCollapseTimer) clearTimeout(autoCollapseTimer);
		};
	});

	/* -------------------------------- Handlers ------------------------------- */

	function handleEnter(e: MouseEvent) {
		onMouseEnter?.(e);
		if (hasDesc) isExpanded = true;
	}

	function handleLeave(e: MouseEvent) {
		onMouseLeave?.(e);
		isExpanded = false;
	}

	function handleTransitionEnd(e: TransitionEvent) {
		if (e.propertyName !== 'height' && e.propertyName !== 'transform') return;
		if (open) return;
		if (!pending) return;
		if (swapTimer) {
			clearTimeout(swapTimer);
			swapTimer = null;
		}
		view = pending.payload;
		applied = pending.key;
		pending = null;
	}

	/* -------------------------------- Swipe ---------------------------------- */

	const SWIPE_DISMISS = 30;
	const SWIPE_MAX = 20;
	let pointerStart: number | null = null;

	function handlePointerMove(e: PointerEvent) {
		if (pointerStart === null || !buttonEl) return;
		const dy = e.clientY - pointerStart;
		const sign = dy > 0 ? 1 : -1;
		const clamped = Math.min(Math.abs(dy), SWIPE_MAX) * sign;
		buttonEl.style.transform = `translateY(${clamped}px)`;
	}

	function handlePointerUp(e: PointerEvent) {
		if (pointerStart === null || !buttonEl) return;
		const dy = e.clientY - pointerStart;
		pointerStart = null;
		buttonEl.style.transform = '';
		buttonEl.removeEventListener('pointermove', handlePointerMove);
		buttonEl.removeEventListener('pointerup', handlePointerUp);
		if (Math.abs(dy) > SWIPE_DISMISS) {
			onDismiss?.();
		}
	}

	function handlePointerDown(e: PointerEvent) {
		if (exiting || !onDismiss) return;
		const target = e.target as HTMLElement;
		if (target.closest('[data-svileo-button]')) return;
		pointerStart = e.clientY;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		if (buttonEl) {
			buttonEl.addEventListener('pointermove', handlePointerMove, {
				passive: true
			});
			buttonEl.addEventListener('pointerup', handlePointerUp, {
				passive: true
			});
		}
	}

	function handleButtonClick(e: MouseEvent) {
		e.preventDefault();
		e.stopPropagation();
		view.button?.onClick();
	}

	/* -------------------------------- Helpers -------------------------------- */

	function isSnippet(val: unknown): val is Snippet {
		return typeof val === 'function';
	}
</script>

<button
	bind:this={buttonEl}
	type="button"
	data-svileo-toast
	data-ready={ready}
	data-expanded={open}
	data-exiting={exiting}
	data-edge={expand}
	data-position={position}
	data-state={view.toastState}
	class={className}
	style={rootStyle}
	onmouseenter={handleEnter}
	onmouseleave={handleLeave}
	ontransitionend={handleTransitionEnd}
	onpointerdown={handlePointerDown}
>
	<div data-svileo-canvas data-edge={expand} style="filter: url(#{filterId})">
		<svg data-svileo-svg width={WIDTH} height={svgHeight} {viewBox}>
			<title>Svileo Notification</title>
			<defs>
				<filter
					id={filterId}
					x="-20%"
					y="-20%"
					width="140%"
					height="140%"
					color-interpolation-filters="sRGB"
				>
					<feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blur" />
					<feColorMatrix
						in="blur"
						mode="matrix"
						values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10"
						result="goo"
					/>
					<feComposite in="SourceGraphic" in2="goo" operator="atop" />
				</filter>
			</defs>
			<rect
				data-svileo-pill
				rx={resolvedRoundness}
				ry={resolvedRoundness}
				fill={view.fill}
				x={pillSpring.current.x}
				width={pillSpring.current.width}
				height={pillSpring.current.height}
			/>
			<rect
				data-svileo-body
				y={HEIGHT}
				width={WIDTH}
				rx={resolvedRoundness}
				ry={resolvedRoundness}
				fill={view.fill}
				height={bodySpring.current.height}
				opacity={bodySpring.current.opacity}
			/>
		</svg>
	</div>

	<div bind:this={headerEl} data-svileo-header data-edge={expand}>
		<div data-svileo-header-stack>
			<div bind:this={innerEl} data-svileo-header-inner data-layer="current">
				<div
					data-svileo-badge
					data-state={headerLayer.current.view.toastState}
					class={headerLayer.current.view.styles?.badge}
				>
					{#if headerLayer.current.view.icon != null}
						{#if isSnippet(headerLayer.current.view.icon)}
							{@render headerLayer.current.view.icon()}
						{/if}
					{:else}
						{@const IconComponent = STATE_ICON[headerLayer.current.view.toastState]}
						<IconComponent />
					{/if}
				</div>
				<span
					data-svileo-title
					data-state={headerLayer.current.view.toastState}
					class={headerLayer.current.view.styles?.title}
				>
					{headerLayer.current.view.title}
				</span>
			</div>
			{#if headerLayer.prev}
				<div data-svileo-header-inner data-layer="prev" data-exiting="true">
					<div
						data-svileo-badge
						data-state={headerLayer.prev.view.toastState}
						class={headerLayer.prev.view.styles?.badge}
					>
						{#if headerLayer.prev.view.icon != null}
							{#if isSnippet(headerLayer.prev.view.icon)}
								{@render headerLayer.prev.view.icon()}
							{/if}
						{:else}
							{@const PrevIconComponent = STATE_ICON[headerLayer.prev.view.toastState]}
							<PrevIconComponent />
						{/if}
					</div>
					<span
						data-svileo-title
						data-state={headerLayer.prev.view.toastState}
						class={headerLayer.prev.view.styles?.title}
					>
						{headerLayer.prev.view.title}
					</span>
				</div>
			{/if}
		</div>
	</div>

	{#if hasDesc}
		<div data-svileo-content data-edge={expand} data-visible={open}>
			<div bind:this={contentEl} data-svileo-description class={view.styles?.description}>
				{#if isSnippet(view.description)}
					{@render view.description()}
				{:else if view.description}
					{view.description}
				{/if}
				{#if view.button}
					<a
						href="#"
						role="button"
						data-svileo-button
						data-state={view.toastState}
						class={view.styles?.button}
						onclick={handleButtonClick}
					>
						{view.button.title}
					</a>
				{/if}
			</div>
		</div>
	{/if}
</button>

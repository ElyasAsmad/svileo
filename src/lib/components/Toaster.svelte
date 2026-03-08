<script lang="ts">
	import { onMount, type Snippet } from "svelte";
	import Svileo from "./Svileo.svelte";
	import {
		store,
		dismissToast,
		timeoutKey,
		DEFAULT_TOAST_DURATION,
		pillAlign,
		expandDir,
		THEME_FILLS,
		type SvileoItem,
		type SvileoOffsetValue,
		type SvileoOffsetConfig,
	} from "../toast";
	import type { SvileoOptions, SvileoPosition } from "../types";
	import { SvelteMap } from "svelte/reactivity";

	interface Props {
		children?: Snippet;
		position?: SvileoPosition;
		offset?: SvileoOffsetValue | SvileoOffsetConfig;
		options?: Partial<SvileoOptions>;
		theme?: "light" | "dark" | "system";
	}

	let {
		children,
		position = "top-right",
		offset,
		options,
		theme,
	}: Props = $props();

	/* ------------------------------ Theme resolution ------------------------- */

	let resolvedTheme: "light" | "dark" = $state("light");

	$effect(() => {
		if (theme === "light" || theme === "dark") {
			resolvedTheme = theme;
			return;
		}
		// system or undefined
		if (typeof window === "undefined") {
			resolvedTheme = "light";
			return;
		}
		const mq = window.matchMedia("(prefers-color-scheme: dark)");
		resolvedTheme = mq.matches ? "dark" : "light";
		const handler = (e: MediaQueryListEvent) => {
			resolvedTheme = e.matches ? "dark" : "light";
		};
		mq.addEventListener("change", handler);
		return () => mq.removeEventListener("change", handler);
	});

	/* ------------------------------ Toast state ------------------------------ */

	let toasts: SvileoItem[] = $state(store.toasts);
	let activeId = $derived.by(() => latest);
	let hovered = false;
	const timers = new SvelteMap<string, number>();

	$effect(() => {
		store.position = position;
		store.options = options;
	});

	function clearAllTimers() {
		for (const t of timers.values()) clearTimeout(t);
		timers.clear();
	}

	function schedule(items: SvileoItem[]) {
		if (hovered) return;
		for (const item of items) {
			if (item.exiting) continue;
			const key = timeoutKey(item);
			if (timers.has(key)) continue;
			if (item.duration === null) continue;
			const dur = item.duration ?? DEFAULT_TOAST_DURATION;
			if (dur <= 0) continue;
			timers.set(
				key,
				window.setTimeout(() => dismissToast(item.id), dur),
			);
		}
	}

	onMount(() => {
		const listener = (next: SvileoItem[]) => {
			toasts = next;
		};
		store.listeners.add(listener);
		return () => {
			store.listeners.delete(listener);
			clearAllTimers();
		};
	});

	// Sync timers and schedule
	$effect(() => {
		const toastKeys = new Set(toasts.map(timeoutKey));
		const toastIds = new Set(toasts.map((t) => t.id));
		for (const [key, timer] of timers) {
			if (!toastKeys.has(key)) {
				clearTimeout(timer);
				timers.delete(key);
			}
		}
		schedule(toasts);
	});

	let latest = $derived.by(() => {
		for (let i = toasts.length - 1; i >= 0; i--) {
			if (!toasts[i].exiting) return toasts[i].id;
		}
		return undefined;
	});

	/* ------------------------------ Handlers --------------------------------- */

	function handleMouseEnter(toastId: string) {
		return (e: MouseEvent) => {
			activeId = toastId;
			if (!hovered) {
				hovered = true;
				clearAllTimers();
			}
		};
	}

	function handleMouseLeave(toastId: string) {
		return (e: MouseEvent) => {
			activeId = latest;
			if (hovered) {
				hovered = false;
				schedule(toasts);
			}
		};
	}

	function handleDismiss(toastId: string) {
		return () => dismissToast(toastId);
	}

	/* ------------------------------ Offset style ----------------------------- */

	function getViewportStyle(pos: SvileoPosition): string {
		if (offset === undefined) return "";

		const o =
			typeof offset === "object"
				? offset
				: ({ top: offset, right: offset, bottom: offset, left: offset } as SvileoOffsetConfig);

		const parts: string[] = [];
		const px = (v: SvileoOffsetValue) =>
			typeof v === "number" ? `${v}px` : v;

		if (pos.startsWith("top") && o.top) parts.push(`top: ${px(o.top)}`);
		if (pos.startsWith("bottom") && o.bottom)
			parts.push(`bottom: ${px(o.bottom)}`);
		if (pos.endsWith("left") && o.left) parts.push(`left: ${px(o.left)}`);
		if (pos.endsWith("right") && o.right)
			parts.push(`right: ${px(o.right)}`);

		return parts.join("; ");
	}

	/* ------------------------------ Grouped positions ------------------------ */

	let activePositions = $derived.by(() => {
		const map = new SvelteMap<SvileoPosition, SvileoItem[]>();
		for (const t of toasts) {
			const pos = t.position ?? position;
			const arr = map.get(pos);
			if (arr) {
				arr.push(t);
			} else {
				map.set(pos, [t]);
			}
		}
		return map;
	});
</script>

{#if children}
	{@render children()}
{/if}

{#each [...activePositions] as [pos, items] (pos)}
	{@const pill = pillAlign(pos)}
	{@const expandDirection = expandDir(pos)}
	<section
		data-svileo-viewport
		data-position={pos}
		data-theme={theme ? resolvedTheme : undefined}
		aria-live="polite"
		style={getViewportStyle(pos)}
	>
		{#each items as item (item.id)}
			<Svileo
				id={item.id}
				state={item.state}
				title={item.title}
				description={item.description}
				position={pill}
				expand={expandDirection}
				icon={item.icon}
				fill={item.fill ?? (theme ? THEME_FILLS[resolvedTheme] : undefined)}
				styles={item.styles}
				button={item.button}
				roundness={item.roundness}
				exiting={item.exiting}
				autoExpandDelayMs={item.autoExpandDelayMs}
				autoCollapseDelayMs={item.autoCollapseDelayMs}
				refreshKey={item.instanceId}
				canExpand={activeId === undefined || activeId === item.id}
				onMouseEnter={handleMouseEnter(item.id)}
				onMouseLeave={handleMouseLeave(item.id)}
				onDismiss={handleDismiss(item.id)}
			/>
		{/each}
	</section>
{/each}

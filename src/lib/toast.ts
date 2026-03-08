// import type { Snippet } from "svelte";
import {
	AUTO_COLLAPSE_DELAY,
	AUTO_EXPAND_DELAY,
	DEFAULT_TOAST_DURATION,
	EXIT_DURATION,
} from "./constants";
import type {
	SvileoOptions,
	SvileoPosition,
	SvileoState,
} from "./types";

/* ---------------------------------- Types --------------------------------- */

interface InternalSvileoOptions extends SvileoOptions {
	id?: string;
	state?: SvileoState;
}

export interface SvileoItem extends InternalSvileoOptions {
	id: string;
	instanceId: string;
	exiting?: boolean;
	autoExpandDelayMs?: number;
	autoCollapseDelayMs?: number;
}

export type SvileoOffsetValue = number | string;
export type SvileoOffsetConfig = Partial<
	Record<"top" | "right" | "bottom" | "left", SvileoOffsetValue>
>;

/* ------------------------------ Global State ------------------------------ */

type SvileoListener = (toasts: SvileoItem[]) => void;

const store = {
	toasts: [] as SvileoItem[],
	listeners: new Set<SvileoListener>(),
	position: "top-right" as SvileoPosition,
	options: undefined as Partial<SvileoOptions> | undefined,

	emit() {
		for (const fn of this.listeners) fn(this.toasts);
	},

	update(fn: (prev: SvileoItem[]) => SvileoItem[]) {
		this.toasts = fn(this.toasts);
		this.emit();
	},
};

let idCounter = 0;
const generateId = () =>
	`${++idCounter}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const timeoutKey = (t: SvileoItem) => `${t.id}:${t.instanceId}`;

/* ------------------------------- Toast API -------------------------------- */

const dismissToast = (id: string) => {
	const item = store.toasts.find((t) => t.id === id);
	if (!item || item.exiting) return;

	store.update((prev) =>
		prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)),
	);

	setTimeout(
		() => store.update((prev) => prev.filter((t) => t.id !== id)),
		EXIT_DURATION,
	);
};

const resolveAutopilot = (
	opts: InternalSvileoOptions,
	duration: number | null,
): { expandDelayMs?: number; collapseDelayMs?: number } => {
	if (opts.autopilot === false || !duration || duration <= 0) return {};
	const cfg = typeof opts.autopilot === "object" ? opts.autopilot : undefined;
	const clamp = (v: number) => Math.min(duration, Math.max(0, v));
	return {
		expandDelayMs: clamp(cfg?.expand ?? AUTO_EXPAND_DELAY),
		collapseDelayMs: clamp(cfg?.collapse ?? AUTO_COLLAPSE_DELAY),
	};
};

const mergeOptions = (options: InternalSvileoOptions) => ({
	...store.options,
	...options,
	styles: { ...store.options?.styles, ...options.styles },
});

const buildSvileoItem = (
	merged: InternalSvileoOptions,
	id: string,
	fallbackPosition?: SvileoPosition,
): SvileoItem => {
	const duration = merged.duration ?? DEFAULT_TOAST_DURATION;
	const auto = resolveAutopilot(merged, duration);
	return {
		...merged,
		id,
		instanceId: generateId(),
		position: merged.position ?? fallbackPosition ?? store.position,
		autoExpandDelayMs: auto.expandDelayMs,
		autoCollapseDelayMs: auto.collapseDelayMs,
	};
};

const createToast = (options: InternalSvileoOptions) => {
	const live = store.toasts.filter((t) => !t.exiting);
	const merged = mergeOptions(options);

	const id = merged.id ?? "svileo-default";
	const prev = live.find((t) => t.id === id);
	const item = buildSvileoItem(merged, id, prev?.position);

	if (prev) {
		store.update((p) => p.map((t) => (t.id === id ? item : t)));
	} else {
		store.update((p) => [...p.filter((t) => t.id !== id), item]);
	}
	return { id, duration: merged.duration ?? DEFAULT_TOAST_DURATION };
};

const updateToast = (id: string, options: InternalSvileoOptions) => {
	const existing = store.toasts.find((t) => t.id === id);
	if (!existing) return;

	const item = buildSvileoItem(mergeOptions(options), id, existing.position);
	store.update((prev) => prev.map((t) => (t.id === id ? item : t)));
};

export interface SvileoPromiseOptions<T = unknown> {
	loading: SvileoOptions;
	success: SvileoOptions | ((data: T) => SvileoOptions);
	error: SvileoOptions | ((err: unknown) => SvileoOptions);
	action?: SvileoOptions | ((data: T) => SvileoOptions);
	position?: SvileoPosition;
}

export const svileo = {
	show: (opts: SvileoOptions) => createToast({ ...opts, state: opts.type }).id,
	success: (opts: SvileoOptions) =>
		createToast({ ...opts, state: "success" }).id,
	error: (opts: SvileoOptions) => createToast({ ...opts, state: "error" }).id,
	warning: (opts: SvileoOptions) =>
		createToast({ ...opts, state: "warning" }).id,
	info: (opts: SvileoOptions) => createToast({ ...opts, state: "info" }).id,
	action: (opts: SvileoOptions) => createToast({ ...opts, state: "action" }).id,

	promise: <T,>(
		promise: Promise<T> | (() => Promise<T>),
		opts: SvileoPromiseOptions<T>,
	): Promise<T> => {
		const { id } = createToast({
			...opts.loading,
			state: "loading",
			duration: null,
			position: opts.position,
		});

		const p = typeof promise === "function" ? promise() : promise;

		p.then((data) => {
			if (opts.action) {
				const actionOpts =
					typeof opts.action === "function" ? opts.action(data) : opts.action;
				updateToast(id, { ...actionOpts, state: "action", id });
			} else {
				const successOpts =
					typeof opts.success === "function"
						? opts.success(data)
						: opts.success;
				updateToast(id, { ...successOpts, state: "success", id });
			}
		}).catch((err) => {
			const errorOpts =
				typeof opts.error === "function" ? opts.error(err) : opts.error;
			updateToast(id, { ...errorOpts, state: "error", id });
		});

		return p;
	},

	dismiss: dismissToast,

	clear: (position?: SvileoPosition) =>
		store.update((prev) =>
			position ? prev.filter((t) => t.position !== position) : [],
		),
};

/* ------------------------------ Exports for Toaster ----------------------- */

export { store, dismissToast, timeoutKey, DEFAULT_TOAST_DURATION };

export const pillAlign = (pos: SvileoPosition) =>
	pos.includes("right") ? "right" : pos.includes("center") ? "center" : "left";

export const expandDir = (pos: SvileoPosition) =>
	pos.startsWith("top") ? ("bottom" as const) : ("top" as const);

export const THEME_FILLS = {
	light: "#1a1a1a",
	dark: "#f2f2f2",
} as const;

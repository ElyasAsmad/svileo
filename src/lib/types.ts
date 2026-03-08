import type { Snippet } from "svelte";

export type SvileoState =
	| "success"
	| "loading"
	| "error"
	| "warning"
	| "info"
	| "action";

export interface SvileoStyles {
	title?: string;
	description?: string;
	badge?: string;
	button?: string;
}

export interface SvileoButton {
	title: string;
	onClick: () => void;
}

export const SVILEO_POSITIONS = [
	"top-left",
	"top-center",
	"top-right",
	"bottom-left",
	"bottom-center",
	"bottom-right",
] as const;

export type SvileoPosition = (typeof SVILEO_POSITIONS)[number];

export interface SvileoOptions {
	title?: string;
	description?: Snippet | string;
	type?: SvileoState;
	position?: SvileoPosition;
	duration?: number | null;
	icon?: Snippet | null;
	styles?: SvileoStyles;
	fill?: string;
	roundness?: number;
	autopilot?: boolean | { expand?: number; collapse?: number };
	button?: SvileoButton;
}

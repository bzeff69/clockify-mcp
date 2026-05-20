import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export function getDefaultConfigPath(): string {
	if (process.platform === "win32") {
		const appData = process.env.APPDATA ?? join(homedir(), "AppData", "Roaming");
		return join(appData, "clockify-mcp", "config.json");
	}
	const xdg = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
	return join(xdg, "clockify-mcp", "config.json");
}

function resolveConfigPath(): string {
	if (process.env.CLOCKIFY_CONFIG_PATH) {
		return process.env.CLOCKIFY_CONFIG_PATH;
	}
	const userPath = getDefaultConfigPath();
	if (existsSync(userPath)) {
		return userPath;
	}
	// Legacy fallback: ./config.json relative to cwd
	const legacy = resolve(process.cwd(), "config.json");
	if (existsSync(legacy)) {
		return legacy;
	}
	return userPath;
}

export interface WorkingHours {
	start: number;
	end: number;
}

export interface AppConfig {
	apiKey: string;
	workspaceId?: string;
	baseUrl: string;
	workingHours?: WorkingHours;
}

const DEFAULT_BASE_URL = "https://api.clockify.me/api/v1";

const norm = (v: unknown): string | undefined => {
	if (typeof v !== "string") {
		return undefined;
	}
	const t = v.trim();
	return t === "" ? undefined : t;
};

const parseHour = (v: unknown): number | undefined => {
	const n = typeof v === "string" ? Number(v) : v;
	if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 23) {
		return undefined;
	}
	return n;
};

export function loadConfig(): AppConfig {
	const configPath = resolveConfigPath();

	let file: Record<string, unknown> = {};
	if (existsSync(configPath)) {
		try {
			file = JSON.parse(readFileSync(configPath, "utf-8"));
		} catch (err) {
			throw new Error(`Failed to read ${configPath}: ${(err as Error).message}`);
		}
	}

	const apiKey = norm(process.env.CLOCKIFY_API_KEY) ?? norm(file.apiKey);
	const workspaceId = norm(process.env.CLOCKIFY_WORKSPACE_ID) ?? norm(file.workspaceId);
	const baseUrl = norm(process.env.CLOCKIFY_BASE_URL) ?? norm(file.baseUrl) ?? DEFAULT_BASE_URL;

	const wh = (file.workingHours ?? {}) as Record<string, unknown>;
	const start = parseHour(process.env.CLOCKIFY_WORK_START) ?? parseHour(wh.start);
	const end = parseHour(process.env.CLOCKIFY_WORK_END) ?? parseHour(wh.end);
	const workingHours: WorkingHours | undefined =
		start !== undefined && end !== undefined ? { start, end } : undefined;

	if (!apiKey) {
		throw new Error(
			`Missing apiKey. Set it in ${configPath} or via CLOCKIFY_API_KEY env var. Run setup.sh / setup.ps1 to bootstrap.`
		);
	}

	return { apiKey, workspaceId, baseUrl, workingHours };
}

export interface TimeEntryInput {
	start: string;
	end: string;
	description?: string;
	projectId?: string;
	taskId?: string;
	tagIds?: string[];
	billable?: boolean;
}

export interface ListParams {
	start?: string;
	end?: string;
	description?: string;
	page?: number;
	pageSize?: number;
}

export interface ListNamedParams {
	name?: string;
	archived?: boolean;
	page?: number;
	pageSize?: number;
}

export interface ClockifyClientOptions {
	apiKey: string;
	baseUrl: string;
	workspaceId?: string;
}

export class ClockifyClient {
	private apiKey: string;
	private baseUrl: string;
	private workspaceId?: string;
	private userId?: string;

	constructor(opts: ClockifyClientOptions) {
		this.apiKey = opts.apiKey;
		this.baseUrl = opts.baseUrl;
		this.workspaceId = opts.workspaceId;
	}

	private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
		const res = await fetch(`${this.baseUrl}${path}`, {
			method,
			headers: {
				"X-Api-Key": this.apiKey,
				"Content-Type": "application/json"
			},
			body: body === undefined ? undefined : JSON.stringify(body)
		});
		if (!res.ok) {
			const text = await res.text();
			throw new Error(`Clockify ${method} ${path} failed (${res.status}): ${text}`);
		}
		if (res.status === 204) {
			return undefined as T;
		}
		return (await res.json()) as T;
	}

	private async ensureContext(): Promise<void> {
		if (this.workspaceId && this.userId) {
			return;
		}
		const user = await this.request<{ id: string; activeWorkspace?: string; defaultWorkspace?: string }>(
			"GET",
			"/user"
		);
		this.userId = user.id;
		this.workspaceId ??= user.activeWorkspace ?? user.defaultWorkspace;
		if (!this.workspaceId) {
			throw new Error("No workspace ID resolved — set CLOCKIFY_WORKSPACE_ID");
		}
	}

	async listTimeEntries(params: ListParams = {}): Promise<unknown[]> {
		await this.ensureContext();
		const q = new URLSearchParams();
		if (params.start) q.set("start", params.start);
		if (params.end) q.set("end", params.end);
		if (params.description) q.set("description", params.description);
		if (params.page) q.set("page", String(params.page));
		if (params.pageSize) q.set("page-size", String(params.pageSize));
		q.set("in-progress", "false");
		const qs = q.toString();
		return this.request<unknown[]>(
			"GET",
			`/workspaces/${this.workspaceId}/user/${this.userId}/time-entries${qs ? `?${qs}` : ""}`
		);
	}

	async getTimeEntry(id: string): Promise<unknown> {
		await this.ensureContext();
		return this.request("GET", `/workspaces/${this.workspaceId}/time-entries/${id}`);
	}

	async createTimeEntry(body: TimeEntryInput): Promise<unknown> {
		await this.ensureContext();
		return this.request("POST", `/workspaces/${this.workspaceId}/time-entries`, body);
	}

	async updateTimeEntry(id: string, body: TimeEntryInput): Promise<unknown> {
		await this.ensureContext();
		return this.request("PUT", `/workspaces/${this.workspaceId}/time-entries/${id}`, body);
	}

	async deleteTimeEntry(id: string): Promise<void> {
		await this.ensureContext();
		await this.request<void>("DELETE", `/workspaces/${this.workspaceId}/time-entries/${id}`);
	}

	private buildNamedQuery(params: ListNamedParams): string {
		const q = new URLSearchParams();
		if (params.name) q.set("name", params.name);
		if (params.archived !== undefined) q.set("archived", String(params.archived));
		if (params.page) q.set("page", String(params.page));
		q.set("page-size", String(params.pageSize ?? 200));
		return q.toString();
	}

	async listProjects(params: ListNamedParams = {}): Promise<unknown[]> {
		await this.ensureContext();
		return this.request<unknown[]>(
			"GET",
			`/workspaces/${this.workspaceId}/projects?${this.buildNamedQuery(params)}`
		);
	}

	async listTags(params: ListNamedParams = {}): Promise<unknown[]> {
		await this.ensureContext();
		return this.request<unknown[]>(
			"GET",
			`/workspaces/${this.workspaceId}/tags?${this.buildNamedQuery(params)}`
		);
	}
}

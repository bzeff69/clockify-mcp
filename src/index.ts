#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { ClockifyClient } from "./clockify.js";
import { loadConfig } from "./config.js";

let config;
try {
	config = loadConfig();
} catch (err) {
	console.error((err as Error).message);
	process.exit(1);
}
const client = new ClockifyClient(config);

const server = new McpServer({ name: "clockify-mcp", version: "0.1.0" });

const isoDate = z.string().describe("ISO 8601 datetime, e.g. 2026-05-12T09:00:00Z");

const textResult = (data: unknown) => ({
	content: [{ type: "text" as const, text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }]
});

server.tool(
	"clockify_list_time_entries",
	"List the current user's time entries. Supports date range, description filter, and pagination.",
	{
		start: isoDate.optional(),
		end: isoDate.optional(),
		description: z.string().optional().describe("Filter by description substring"),
		page: z.number().int().positive().optional(),
		pageSize: z.number().int().positive().max(200).optional()
	},
	async (args) => textResult(await client.listTimeEntries(args))
);

server.tool(
	"clockify_get_time_entry",
	"Get a single time entry by ID.",
	{ id: z.string() },
	async ({ id }) => textResult(await client.getTimeEntry(id))
);

server.tool(
	"clockify_create_time_entry",
	"Log a completed time entry. Both `start` and `end` are required.",
	{
		start: isoDate,
		end: isoDate,
		description: z.string().optional(),
		projectId: z.string().optional(),
		taskId: z.string().optional(),
		tagIds: z.array(z.string()).optional(),
		billable: z.boolean().optional()
	},
	async (args) => textResult(await client.createTimeEntry(args))
);

server.tool(
	"clockify_update_time_entry",
	"Update an existing time entry. Clockify requires `start` and `end` on every update.",
	{
		id: z.string(),
		start: isoDate,
		end: isoDate,
		description: z.string().optional(),
		projectId: z.string().optional(),
		taskId: z.string().optional(),
		tagIds: z.array(z.string()).optional(),
		billable: z.boolean().optional()
	},
	async ({ id, ...rest }) => textResult(await client.updateTimeEntry(id, rest))
);

server.tool(
	"clockify_delete_time_entry",
	"Delete a time entry by ID.",
	{ id: z.string() },
	async ({ id }) => {
		await client.deleteTimeEntry(id);
		return textResult(`Deleted ${id}`);
	}
);

const namedListShape = {
	name: z.string().optional().describe("Substring filter on name"),
	archived: z.boolean().optional().describe("Include archived items. Default: active only."),
	page: z.number().int().positive().optional(),
	pageSize: z.number().int().positive().max(5000).optional()
};

server.tool(
	"clockify_list_projects",
	"List projects in the workspace. Returns id, name, color, clientId, clientName, billable, archived. Call this before creating a time entry to find the correct projectId.",
	namedListShape,
	async (args) => textResult(await client.listProjects(args))
);

server.tool(
	"clockify_list_tags",
	"List tags in the workspace. Returns id, name, archived. Call this before creating a time entry to find the correct tagIds.",
	namedListShape,
	async (args) => textResult(await client.listTags(args))
);

server.tool(
	"clockify_get_working_hours",
	"Get the user's typical work day start and end hours (0-23 in 24h time). Useful when creating time entries — e.g. if user says 'I worked on X today', assume the day spans these hours.",
	{},
	async () => {
		if (!config.workingHours) {
			return textResult("Working hours are not configured. Run setup.sh / setup.ps1 to set them.");
		}
		return textResult({
			start: config.workingHours.start,
			end: config.workingHours.end,
			note: "Hours are in 24-hour format (e.g. 9 = 9 AM, 17 = 5 PM). The user's local timezone applies."
		});
	}
);

await server.connect(new StdioServerTransport());

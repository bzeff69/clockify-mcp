#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
REPO_DIR="$(pwd)"

CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/clockify-mcp"
CONFIG_FILE="$CONFIG_DIR/config.json"
PLACEHOLDER="your_clockify_api_key_here"
DEFAULT_BASE_URL="https://api.clockify.me/api/v1"
MIN_NODE_MAJOR=22

if ! command -v node >/dev/null 2>&1; then
	echo "Node.js not installed. Install Node $MIN_NODE_MAJOR+ from https://nodejs.org (or via nvm)." >&2
	exit 1
fi
node_major=$(node -p "process.versions.node.split('.')[0]")
if (( node_major < MIN_NODE_MAJOR )); then
	echo "Node $MIN_NODE_MAJOR+ required (you have $(node -v))." >&2
	exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
	echo "npm not found (usually ships with Node)." >&2
	exit 1
fi

mkdir -p "$CONFIG_DIR"
chmod 700 "$CONFIG_DIR"

get_string() {
	local field="$1"
	[[ -f "$CONFIG_FILE" ]] || return 0
	grep -E "\"$field\"" "$CONFIG_FILE" | head -1 \
		| sed -E "s/.*\"$field\"[[:space:]]*:[[:space:]]*\"([^\"]*)\".*/\1/" || true
}

get_nested_number() {
	local field="$1"
	[[ -f "$CONFIG_FILE" ]] || return 0
	awk -v field="\"$field\"" '
		/"workingHours"/ { in_block = 1; next }
		in_block && /}/ { in_block = 0 }
		in_block && $0 ~ field {
			match($0, /[0-9]+/)
			if (RSTART > 0) print substr($0, RSTART, RLENGTH)
			exit
		}
	' "$CONFIG_FILE"
}

prompt_hour() {
	local label="$1"
	local input
	while true; do
		read -r -p "$label (whole number, 0-23): " input
		if [[ "$input" =~ ^[0-9]+$ ]] && [ "$input" -ge 0 ] && [ "$input" -le 23 ]; then
			printf '%s' "$input"
			return
		fi
		echo "  Please enter a whole number between 0 and 23 — no decimals." >&2
	done
}

api_key=$(get_string "apiKey")
workspace_id=$(get_string "workspaceId")
base_url=$(get_string "baseUrl")
work_start=$(get_nested_number "start")
work_end=$(get_nested_number "end")

[[ -z "$base_url" ]] && base_url="$DEFAULT_BASE_URL"

if [[ -z "$api_key" || "$api_key" == "$PLACEHOLDER" ]]; then
	echo "No Clockify API key configured."
	echo "Get one at: Clockify -> avatar -> Preferences -> Advanced -> API"
	read -rs -p "Paste your API key: " api_key
	echo ""
	if [[ -z "${api_key}" ]]; then
		echo "Error: API key cannot be empty." >&2
		exit 1
	fi
fi

if [[ -z "$work_start" ]]; then
	echo ""
	echo "Typical working hours (whole numbers only — no decimals)."
	work_start=$(prompt_hour "What time do you usually start work?")
fi
if [[ -z "$work_end" ]]; then
	work_end=$(prompt_hour "What time do you usually finish work?")
fi

cat > "$CONFIG_FILE" <<EOF
{
  "apiKey": "$api_key",
  "workspaceId": "$workspace_id",
  "baseUrl": "$base_url",
  "workingHours": {
    "start": $work_start,
    "end": $work_end
  }
}
EOF
chmod 600 "$CONFIG_FILE"
echo "Saved $CONFIG_FILE (chmod 600)"

echo ""
echo "Installing dependencies..."
npm install --no-audit --no-fund

echo ""
echo "Building..."
npm run build

echo ""
echo "Smoke testing..."
response=$(echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' \
	| node dist/index.js \
	|| true)

if echo "$response" | grep -q "clockify_list_time_entries"; then
	tool_count=$(echo "$response" | grep -oE '"name":"clockify_[^"]*"' | wc -l | tr -d ' ')
	echo "OK — $tool_count tools registered."
else
	echo "Smoke test failed. Response:" >&2
	echo "$response" >&2
	exit 1
fi

echo ""
echo "Done. Add this to your MCP client config:"
cat <<EOF
{
  "mcpServers": {
    "clockify": {
      "command": "node",
      "args": ["$REPO_DIR/dist/index.js"]
    }
  }
}
EOF

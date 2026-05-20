#Requires -Version 5
$ErrorActionPreference = 'Stop'

Set-Location -Path $PSScriptRoot
$RepoDir = (Get-Location).Path

$ConfigDir      = Join-Path $env:APPDATA 'clockify-mcp'
$ConfigFile     = Join-Path $ConfigDir 'config.json'
$ExampleFile    = 'config.example.json'
$Placeholder    = 'your_clockify_api_key_here'
$DefaultBaseUrl = 'https://api.clockify.me/api/v1'
$MinNodeMajor   = 22

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
	Write-Error "Node.js not installed. Install Node $MinNodeMajor+ from https://nodejs.org"
	exit 1
}
$nodeMajor = [int](node -p "process.versions.node.split('.')[0]")
if ($nodeMajor -lt $MinNodeMajor) {
	Write-Error "Node $MinNodeMajor+ required (you have $(node -v))."
	exit 1
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
	Write-Error "npm not found (usually ships with Node)."
	exit 1
}

New-Item -Path $ConfigDir -ItemType Directory -Force | Out-Null

function Read-Hour {
	param([string]$Label)
	while ($true) {
		$raw = Read-Host "$Label (whole number, 0-23)"
		if ($raw -match '^\d+$') {
			$n = [int]$raw
			if ($n -ge 0 -and $n -le 23) {
				return $n
			}
		}
		Write-Host "  Please enter a whole number between 0 and 23 — no decimals." -ForegroundColor Yellow
	}
}

$config = $null
if (Test-Path $ConfigFile) {
	$config = Get-Content $ConfigFile -Raw | ConvertFrom-Json
} elseif (Test-Path $ExampleFile) {
	$config = Get-Content $ExampleFile -Raw | ConvertFrom-Json
} else {
	$config = [pscustomobject]@{
		apiKey       = ''
		workspaceId  = ''
		baseUrl      = $DefaultBaseUrl
		workingHours = $null
	}
}

if (-not $config.apiKey -or $config.apiKey -eq $Placeholder) {
	Write-Host "No Clockify API key configured."
	Write-Host "Get one at: Clockify -> avatar -> Preferences -> Advanced -> API"
	$secure = Read-Host "Paste your API key" -AsSecureString
	$apiKey = [System.Net.NetworkCredential]::new('', $secure).Password
	if ([string]::IsNullOrWhiteSpace($apiKey)) {
		Write-Error "API key cannot be empty."
		exit 1
	}
	$config.apiKey = $apiKey
}

$hasStart = $config.workingHours -and ($null -ne $config.workingHours.start)
$hasEnd   = $config.workingHours -and ($null -ne $config.workingHours.end)

if (-not $hasStart -or -not $hasEnd) {
	Write-Host ""
	Write-Host "Typical working hours (whole numbers only — no decimals)."
	if (-not $config.workingHours) {
		$config | Add-Member -NotePropertyName workingHours -NotePropertyValue ([pscustomobject]@{}) -Force
	}
	if (-not $hasStart) {
		$start = Read-Hour "What time do you usually start work?"
		$config.workingHours | Add-Member -NotePropertyName start -NotePropertyValue $start -Force
	}
	if (-not $hasEnd) {
		$end = Read-Hour "What time do you usually finish work?"
		$config.workingHours | Add-Member -NotePropertyName end -NotePropertyValue $end -Force
	}
}

if ([string]::IsNullOrWhiteSpace($config.baseUrl)) {
	$config.baseUrl = $DefaultBaseUrl
}

$config | ConvertTo-Json -Depth 5 | Set-Content -Path $ConfigFile -Encoding UTF8
Write-Host "Saved $ConfigFile"

Write-Host ""
Write-Host "Installing dependencies..."
& npm install --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "Building..."
& npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "Smoke testing..."
$request = '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
$response = $request | & node 'dist/index.js'

if ($response -match 'clockify_list_time_entries') {
	$count = ([regex]::Matches($response, '"name":"clockify_')).Count
	Write-Host "OK - $count tools registered." -ForegroundColor Green
} else {
	Write-Error "Smoke test failed. Response:`n$response"
	exit 1
}

$entryPath = (Join-Path $RepoDir 'dist/index.js') -replace '\\','/'
Write-Host ""
Write-Host "Done. Add this to your MCP client config:"
@"
{
  "mcpServers": {
    "clockify": {
      "command": "node",
      "args": ["$entryPath"]
    }
  }
}
"@

<#
.SYNOPSIS
  Safely manages Labeler test domains in the Windows hosts file (C:\Windows\System32\drivers\etc\hosts).
.DESCRIPTION
  Must be executed in PowerShell run as Administrator.
#>

param (
    [Parameter(Position=0)]
    [ValidateSet("add", "remove", "check")]
    [string]$Action = "add"
)

$hostsPath = "$env:windir\System32\drivers\etc\hosts"
$startMarker = "### BEGIN LABELER FAKE DOMAINS ###"
$endMarker = "### END LABELER FAKE DOMAINS ###"

$domainsBlock = @"
$startMarker
127.0.0.1 labeler.test
127.0.0.1 app.labeler.test
127.0.0.1 mpa.labeler.test
127.0.0.1 spa.labeler.test
127.0.0.1 portal.labeler.test
127.0.0.1 state.labeler.test
127.0.0.1 mutator.labeler.test
127.0.0.1 stress.labeler.test
127.0.0.1 prod.acme.test
127.0.0.1 staging.acme.test
$endMarker
"@

function Check-Hosts {
    Write-Host "Checking $hostsPath for Labeler domains..."
    $content = Get-Content $hostsPath -Raw
    if ($content -match [regex]::Escape($startMarker)) {
        Write-Host "✓ Managed block found in hosts file." -ForegroundColor Green
        return $true
    } else {
        Write-Host "✗ Labeler fake domains are NOT installed." -ForegroundColor Yellow
        return $false
    }
}

function Remove-Hosts {
    Write-Host "Removing Labeler domain block..."
    $content = Get-Content $hostsPath -Raw
    $pattern = "(?s)\r?\n?" + [regex]::Escape($startMarker) + ".*?" + [regex]::Escape($endMarker) + "\r?\n?"
    $newContent = [regex]::Replace($content, $pattern, "`r`n")
    Set-Content -Path $hostsPath -Value $newContent -Force
    Write-Host "✓ Successfully removed Labeler fake domains." -ForegroundColor Green
}

function Add-Hosts {
    if (Check-Hosts) {
        Remove-Hosts
    }
    Write-Host "Adding Labeler fake domains..."
    $content = Get-Content $hostsPath -Raw
    $newContent = $content.TrimEnd() + "`r`n`r`n" + $domainsBlock + "`r`n"
    Set-Content -Path $hostsPath -Value $newContent -Force
    Write-Host "✓ Successfully installed Labeler fake domains to $hostsPath." -ForegroundColor Green
}

switch ($Action) {
    "check"  { Check-Hosts }
    "remove" { Remove-Hosts }
    "add"    { Add-Hosts }
}

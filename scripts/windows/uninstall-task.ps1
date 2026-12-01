# Copyright 2026 The Ownpace authors (Apache-2.0)
#
# Remove the scheduled task, and DELIBERATELY NOT the data
# (workplan 0015 T3 Phase 3).
#
# The counterpart to install-task.ps1. It exists in the same commit as the
# installer on purpose: a thing that installs itself and cannot be removed is
# not finished, and "we will write the uninstaller later" is how a machine ends
# up with a task nobody can name pointing at a directory nobody remembers.
#
# WHAT IT WILL NOT DO. `C:\ProgramData\OpenMigrate` holds the migration ledger --
# the record of every item copied, which is what makes a re-run idempotent
# rather than duplicating a customer's mailbox. Removing the software must never
# remove that (hard rule 2: non-destructive by default). `-IncludeData` exists
# for someone who genuinely means it, and it asks first.
#
# IT ASKS BECAUSE OF `ConfirmImpact = 'High'`, and until 2026-12-01 it did not
# (an outside, read-only check, RSK-01 F15). `SupportsShouldProcess` alone
# makes the impact Medium, and PowerShell asks only for an impact at or above
# $ConfirmPreference, which is High unless somebody lowered it -- so
# `-IncludeData` deleted the ledger straight after its warnings, on whatever
# -DataRoot was typed, through `-Path`, which expands wildcards. Now it asks,
# every removal names its path with -LiteralPath, and a data root that does
# not hold the appliance's own `pglite` and `config` folders (install-task.ps1
# makes both) is refused before anything is changed.
#
# UNTESTED ON WINDOWS -- written on Linux.

#Requires -RunAsAdministrator
[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'High')]
param(
    [string] $TaskName = 'OpenMigrateAppliance',

    [string] $DataRoot = 'C:\ProgramData\OpenMigrate',

    # The installed payload, so the generated launcher can be cleaned up too.
    [string] $PayloadPath,

    # Delete the ledger as well. Off by default, and prompts even when set.
    [switch] $IncludeData
)

$ErrorActionPreference = 'Stop'

# The data root is checked FIRST, before the task is touched: a refusal here
# leaves the machine exactly as it was, so the command can be run again with
# the right -DataRoot rather than finished by hand.
if ($IncludeData) {
    if ([string]::IsNullOrWhiteSpace($DataRoot)) {
        throw 'Refusing -IncludeData: -DataRoot is empty, so there is no data root to delete. Nothing has been changed.'
    }
    if (-not (Test-Path -LiteralPath $DataRoot -PathType Container)) {
        throw "Refusing -IncludeData: '$DataRoot' is not a folder, so it is not the appliance's data root. Nothing has been changed."
    }
    $dataRootToDelete = (Get-Item -LiteralPath $DataRoot).FullName
    foreach ($own in @('pglite', 'config')) {
        if (-not (Test-Path -LiteralPath (Join-Path $dataRootToDelete $own) -PathType Container)) {
            throw "Refusing -IncludeData: '$dataRootToDelete' holds no '$own' folder, so it is not the " +
                  "appliance's data root (install-task.ps1 makes 'pglite' and 'config' in it). Nothing has been changed."
        }
    }
}

$task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($task) {
    if ($task.State -eq 'Running') {
        Stop-ScheduledTask -TaskName $TaskName
        Write-Host "stopped '$TaskName'"
    }
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "removed the '$TaskName' task"
} else {
    # Say so rather than succeeding silently: "nothing happened" and "it was
    # already gone" look identical from the outside, and only one of them means
    # you were looking at the right machine.
    Write-Host "no task named '$TaskName' -- nothing to remove"
}

if ($PayloadPath) {
    $launcher = Join-Path $PayloadPath 'service-launch.cmd'
    if (Test-Path -LiteralPath $launcher) {
        Remove-Item -LiteralPath $launcher
        Write-Host "removed $launcher"
    }
}

# The Start Menu shortcut install-task.ps1 wrote. Removed unconditionally --
# it points at a UI that is no longer served, and a shortcut to nothing is the
# classic uninstall leftover.
# BOTH names, because the product was renamed (ADR-0040) and a machine installed
# before the rename carries the old one. Uninstalling with only the new literal
# would leave exactly the leftover this block exists to prevent.
$startMenuDir = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs'
foreach ($name in @('Ownpace.url', 'Open Migration Stack.url')) {
    $shortcut = Join-Path $startMenuDir $name
    if (Test-Path -LiteralPath $shortcut) {
        Remove-Item -LiteralPath $shortcut
        Write-Host "removed Start Menu shortcut '$shortcut'"
    }
}

if ($IncludeData) {
    Write-Warning "$dataRootToDelete holds the migration ledger: the record of what has already been"
    Write-Warning "copied. Without it, a re-run cannot tell a copied item from a new one and"
    Write-Warning "will duplicate mail on the target."
    if ($PSCmdlet.ShouldProcess($dataRootToDelete, 'DELETE the migration ledger')) {
        Remove-Item -LiteralPath $dataRootToDelete -Recurse -Force
        Write-Host "deleted $dataRootToDelete"
    } else {
        Write-Host "LEFT IN PLACE: $dataRootToDelete"
    }
} else {
    Write-Host ''
    Write-Host "LEFT IN PLACE: $DataRoot"
    Write-Host "  That is the migration ledger, not scratch space. Pass -IncludeData if you"
    Write-Host "  really want it gone."
}

param(
    [Parameter(Mandatory = $true)]
    [ValidateSet(
        'HubFrontend',
        'HubBackend',
        'CompanionFrontend',
        'CompanionBackend',
        'DailyBusinessAffairsFrontend',
        'DailyBusinessAffairsBackend'
    )]
    [string]$Service
)

$workspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$services = @{
    HubFrontend = @{
        Directory = 'hub\frontend'
        Command = 'npm.cmd run dev'
    }
    HubBackend = @{
        Directory = '.'
        Command = '& .\gradlew.bat -p hub/backend bootRun'
    }
    CompanionFrontend = @{
        Directory = 'projects\companion\frontend'
        Command = 'npm.cmd run dev'
    }
    CompanionBackend = @{
        Directory = '.'
        Command = '& .\gradlew.bat -p projects/companion/backend bootRun'
    }
    DailyBusinessAffairsFrontend = @{
        Directory = 'projects\daily-business-affairs'
        Command = 'npm.cmd run dev:frontend'
    }
    DailyBusinessAffairsBackend = @{
        Directory = 'projects\daily-business-affairs\backend'
        Command = 'npm.cmd run dev'
    }
}

$serviceConfig = $services[$Service]
$workingDirectory = (Resolve-Path (Join-Path $workspaceRoot $serviceConfig.Directory)).Path
$launchCommand = "Set-Location -LiteralPath '$workingDirectory'; $($serviceConfig.Command)"

Start-Process -FilePath 'powershell.exe' `
    -ArgumentList @('-NoLogo', '-NoExit', '-Command', $launchCommand) `
    -WorkingDirectory $workingDirectory `
    -WindowStyle Normal

$ErrorActionPreference = 'Stop'
$workspaceRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

$services = @(
    @{ Name = 'Hub frontend'; Directory = 'hub\frontend'; Port = 5173; Command = 'npm.cmd run dev' }
    @{ Name = 'Hub backend'; Directory = '.'; Port = 8081; Command = '& .\gradlew.bat -p hub/backend bootRun' }
    @{ Name = 'Companion frontend'; Directory = 'projects\companion\frontend'; Port = 5174; Command = '$env:PORT=5174; npm.cmd run dev' }
    @{ Name = 'Companion backend'; Directory = '.'; Port = 8082; Command = '& .\gradlew.bat -p projects/companion/backend bootRun' }
    @{ Name = 'Daily Business Affairs frontend'; Directory = 'projects\daily-business-affairs'; Port = 5175; Command = 'npm.cmd run dev:frontend' }
    @{ Name = 'Daily Business Affairs backend'; Directory = 'projects\daily-business-affairs\backend'; Port = 8083; Command = 'npm.cmd run dev' }
    @{ Name = 'The Edible Cart frontend'; Directory = 'projects\TheEdibleCart\frontend'; Port = 5176; Command = 'npm.cmd run dev -- --host 0.0.0.0 --port 5176' }
    @{ Name = 'The Edible Cart backend'; Directory = 'projects\TheEdibleCart\backend'; Port = 8084; Command = 'mvn.cmd spring-boot:run "-Dspring-boot.run.arguments=--server.port=8084"' }
    @{ Name = 'SpendWise frontend'; Directory = 'projects\SpendWise'; Port = 5178; Command = 'npm.cmd run dev -- --host 0.0.0.0 --port 5178' }
    @{ Name = 'SpendWise backend'; Directory = 'projects\SpendWise\backend'; Port = 8085; Command = '$env:PORT=8085; $env:SPENDWISE_ALLOWED_ORIGIN="http://localhost:5178"; mvn.cmd spring-boot:run' }
)

$jobs = @()
foreach ($service in $services) {
    $directory = (Resolve-Path (Join-Path $workspaceRoot $service.Directory)).Path
    $jobs += Start-Job -Name $service.Name -ArgumentList $directory, $service.Command -ScriptBlock {
        param($workingDirectory, $command)
        Set-Location -LiteralPath $workingDirectory
        Invoke-Expression $command
    }
    Write-Host "Started $($service.Name)"
}

Write-Host "Checking readiness on all $($services.Count) service ports (timeout: 120 seconds)..."
$pending = @($services)
$deadline = [DateTime]::UtcNow.AddSeconds(120)
$reported = @{}

while ($pending.Count -gt 0 -and [DateTime]::UtcNow -lt $deadline) {
    foreach ($job in $jobs) {
        Receive-Job -Job $job | ForEach-Object { Write-Host "[$($job.Name)] $_" }
    }

    foreach ($service in @($pending)) {
        $job = $jobs | Where-Object Name -eq $service.Name | Select-Object -First 1
        $client = [System.Net.Sockets.TcpClient]::new()
        $connected = $false
        try {
            $connect = $client.BeginConnect('127.0.0.1', $service.Port, $null, $null)
            if ($connect.AsyncWaitHandle.WaitOne(250, $false)) {
                $client.EndConnect($connect)
                $connected = $true
            }
        }
        catch { }
        finally { $client.Dispose() }

        if ($connected) {
            Write-Host "[READY] $($service.Name) is accepting connections on port $($service.Port)." -ForegroundColor Green
            $pending = @($pending | Where-Object Name -ne $service.Name)
            $reported[$service.Name] = 'Ready'
        }
        elseif ($job.State -in @('Failed', 'Completed', 'Stopped')) {
            Write-Host "[FAILED] $($service.Name) exited with state $($job.State) before port $($service.Port) became ready." -ForegroundColor Red
            Receive-Job -Job $job | ForEach-Object { Write-Host "[$($job.Name)] $_" }
            $pending = @($pending | Where-Object Name -ne $service.Name)
            $reported[$service.Name] = 'Failed'
        }
    }

    if ($pending.Count -gt 0) { Start-Sleep -Seconds 1 }
}

foreach ($service in $pending) {
    Write-Host "[TIMEOUT] $($service.Name) did not open port $($service.Port) within 120 seconds." -ForegroundColor Red
    $reported[$service.Name] = 'Timed out'
}

$readyCount = @($reported.Values | Where-Object { $_ -eq 'Ready' }).Count
$failedCount = $services.Count - $readyCount
Write-Host "Readiness summary: $readyCount/$($services.Count) ready; $failedCount failed or timed out."
Write-Host 'Streaming service output. Press Ctrl+C to stop all services.'
try {
    while (($jobs | Where-Object State -eq 'Running').Count -gt 0) {
        foreach ($job in $jobs) {
            Receive-Job -Job $job | ForEach-Object {
                Write-Host "[$($job.Name)] $_"
            }
            if ($job.State -in @('Failed', 'Completed', 'Stopped') -and -not $reported.ContainsKey($job.Name + ':exit')) {
                Write-Host "[EXIT] $($job.Name) stopped with state $($job.State)." -ForegroundColor Red
                $reported[$job.Name + ':exit'] = $true
            }
        }
        Start-Sleep -Milliseconds 250
    }
    foreach ($job in $jobs) {
        Receive-Job -Job $job | ForEach-Object { Write-Host "[$($job.Name)] $_" }
        if ($job.State -ne 'Completed') {
            Write-Warning "[$($job.Name)] exited with state $($job.State)."
        }
    }
}
finally {
    $jobs | Stop-Job -ErrorAction SilentlyContinue
    $jobs | Remove-Job -Force -ErrorAction SilentlyContinue
    Write-Host 'All service jobs stopped.'
}

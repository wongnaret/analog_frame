[CmdletBinding()]
param (
    [Parameter(Position = 0)]
    [string]$FolderName,

    [Parameter()]
    [string]$Date,

    [Parameter()]
    [string]$Time,

    [Parameter()]
    [string]$Film,

    [Parameter()]
    [string]$BoxISO,

    [Parameter()]
    [string]$ISO,

    [Parameter()]
    [string]$PushPull,

    [Parameter()]
    [string]$DevProcess,

    [Parameter()]
    [string]$Camera,

    [Parameter()]
    [string]$Lens,

    [Parameter()]
    [string]$Scanner,

    [Parameter()]
    [string]$Artist
)

# Enable UTF-8 console & ExifTool handling (script itself stays 100% ASCII-safe for PowerShell 5.1)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { $PWD.Path }
$targetPath = $null

if ($FolderName) {
    $cleanFolder = $FolderName.Trim().Trim('"', "'").TrimEnd('\', '/')
    if ([System.IO.Path]::IsPathRooted($cleanFolder) -and (Test-Path -LiteralPath $cleanFolder)) {
        $targetPath = (Get-Item -LiteralPath $cleanFolder).FullName
    } elseif (Test-Path -LiteralPath (Join-Path $scriptDir $cleanFolder)) {
        $targetPath = (Get-Item -LiteralPath (Join-Path $scriptDir $cleanFolder)).FullName
    } elseif (Test-Path -LiteralPath (Join-Path $PWD.Path $cleanFolder)) {
        $targetPath = (Get-Item -LiteralPath (Join-Path $PWD.Path $cleanFolder)).FullName
    } else {
        Write-Host "[Error] Folder not found: $FolderName" -ForegroundColor Red
        exit 1
    }
} else {
    $currentDir = (Get-Item -LiteralPath $scriptDir).FullName

    while ($true) {
        $directImages = @(Get-ChildItem -LiteralPath $currentDir -File |
            Where-Object { $_.Extension -match '^\.(jpe?g|png|tiff?)$' })
        $subDirs = @(Get-ChildItem -LiteralPath $currentDir -Directory |
            Where-Object { $_.Name -ne 'exiftool_files' } |
            Sort-Object Name)

        Write-Host "`n=== Select Photo Folder ===" -ForegroundColor Cyan
        Write-Host "Current: $currentDir ($($directImages.Count) image(s) here)" -ForegroundColor White

        if ($subDirs.Count -eq 0) {
            if ($directImages.Count -gt 0) {
                $targetPath = $currentDir
                break
            }
            Write-Host "No subfolders or images in this folder." -ForegroundColor Yellow
            $choice = (Read-Host "Type '..' to go up, enter a folder path, or 'q' to quit").Trim()
        } else {
            Write-Host "Subfolders:" -ForegroundColor Gray
            for ($i = 0; $i -lt $subDirs.Count; $i++) {
                Write-Host "  [$($i + 1)] $($subDirs[$i].Name)" -ForegroundColor Gray
            }
            Write-Host ""
            $canUseHere = ($directImages.Count -gt 0)
            $hereHint = if ($canUseHere) { "Enter/0 = use current folder ($($directImages.Count) img), " } else { "" }
            $choice = (Read-Host "${hereHint}1-$($subDirs.Count) or name = open subfolder, '..' = up, 'q' = quit").Trim()
        }

        if ($choice -eq 'q' -or $choice -eq 'Q') {
            Write-Host "Cancelled." -ForegroundColor Yellow
            exit 0
        }

        if ([string]::IsNullOrWhiteSpace($choice) -or $choice -eq '0' -or $choice -eq '.') {
            if ($directImages.Count -gt 0) {
                $targetPath = $currentDir
                break
            }
            Write-Host "   No image files directly in this folder. Please select a subfolder." -ForegroundColor Yellow
            continue
        }

        if ($choice -eq '..') {
            $parent = Split-Path -Path $currentDir -Parent
            if ($parent -and (Test-Path -LiteralPath $parent)) {
                $currentDir = (Get-Item -LiteralPath $parent).FullName
            } else {
                Write-Host "   Already at drive root." -ForegroundColor Yellow
            }
            continue
        }

        $parsedIdx = 0
        if ([int]::TryParse($choice, [ref]$parsedIdx) -and $parsedIdx -ge 1 -and $parsedIdx -le $subDirs.Count) {
            $currentDir = $subDirs[$parsedIdx - 1].FullName
            continue
        }

        $cleanChoice = $choice.Trim('"', "'").TrimEnd('\', '/')
        if ([System.IO.Path]::IsPathRooted($cleanChoice) -and (Test-Path -LiteralPath $cleanChoice -PathType Container)) {
            $currentDir = (Get-Item -LiteralPath $cleanChoice).FullName
            continue
        }
        $childCandidate = Join-Path $currentDir $cleanChoice
        if (Test-Path -LiteralPath $childCandidate -PathType Container) {
            $currentDir = (Get-Item -LiteralPath $childCandidate).FullName
            continue
        }

        Write-Host "   Folder not found: $choice" -ForegroundColor Red
    }
}

$files = @(Get-ChildItem -LiteralPath $targetPath -File |
    Where-Object { $_.Extension -match '^\.(jpe?g|png|tiff?)$' } |
    Sort-Object Name)

if ($files.Count -eq 0) {
    Write-Host "[Warning] No image files found in [$targetPath]" -ForegroundColor Yellow
    exit 0
}

Write-Host "`nFound $($files.Count) image(s) in [$targetPath]`n" -ForegroundColor Green
Write-Host "--- Enter EXIF Metadata ---" -ForegroundColor Cyan

# [1] Shooting Date
$parsedDate = [datetime]::MinValue
[string[]]$dateFormats = @('yyyy-MM-dd', 'yyyy/MM/dd', 'yyyy:MM:dd', 'yyyy-M-d', 'yyyy/M/d', 'yyyy:M:d')

if ($Date) {
    $isValidDate = [datetime]::TryParseExact(
        $Date.Trim(),
        $dateFormats,
        [System.Globalization.CultureInfo]::InvariantCulture,
        [System.Globalization.DateTimeStyles]::None,
        [ref]$parsedDate
    )
    if (-not $isValidDate) {
        Write-Host "   Invalid -Date format ($Date). Expected YYYY-MM-DD." -ForegroundColor Red
        $Date = $null
    }
}

if (-not $Date) {
    do {
        $dateInput = (Read-Host "[1/11] Shooting Date (YYYY-MM-DD, e.g. 2026-09-13)").Trim()
        $isValidDate = [datetime]::TryParseExact(
            $dateInput,
            $dateFormats,
            [System.Globalization.CultureInfo]::InvariantCulture,
            [System.Globalization.DateTimeStyles]::None,
            [ref]$parsedDate
        )
        if (-not $isValidDate) {
            Write-Host "   Invalid date format. Please enter YYYY-MM-DD (e.g. 2026-09-13)." -ForegroundColor Red
        }
    } until ($isValidDate)
}

# [2] Start Time
$parsedTime = [timespan]::Zero
$isValidTime = $false

if ($Time) {
    $timeInput = $Time.Trim()
    if ($timeInput -match '^\d{1,2}:\d{2}$') { $timeInput += ":00" }
    $isValidTime = [timespan]::TryParse($timeInput, [ref]$parsedTime)
    if (-not $isValidTime) {
        Write-Host "   Invalid -Time format ($Time)." -ForegroundColor Red
        $Time = $null
    }
}

if (-not $Time) {
    do {
        $timeInput = (Read-Host "[2/11] Start Time for first frame (HH:mm or HH:mm:ss | Enter for 12:00:00)").Trim()
        if ([string]::IsNullOrWhiteSpace($timeInput)) {
            $parsedTime = [timespan]::FromHours(12)
            $isValidTime = $true
        } else {
            if ($timeInput -match '^\d{1,2}:\d{2}$') { $timeInput += ":00" }
            $isValidTime = [timespan]::TryParse($timeInput, [ref]$parsedTime)
            if (-not $isValidTime) {
                Write-Host "   Invalid time format. Please enter HH:mm or HH:mm:ss." -ForegroundColor Red
            }
        }
    } until ($isValidTime)
}

$startDate = $parsedDate.Date.Add($parsedTime)

# [3] Film Stock
$filmStock = if ($Film) { $Film.Trim() } else {
    (Read-Host "[3/11] Film Stock (e.g. Ilford HP5 Plus 400, Kodak Vision3 500T AHU)").Trim()
}

$defaultBoxIso = if ($filmStock -match '\b(\d{2,4})\b') { $matches[1] } else { "400" }

# [4] Box ISO
$boxIsoInput = if ($PSBoundParameters.ContainsKey('BoxISO')) { $BoxISO.Trim() } else { $null }
if ($boxIsoInput -and ($boxIsoInput -notmatch '^\d+$')) {
    Write-Host "   Invalid -BoxISO ($BoxISO). Must be numeric." -ForegroundColor Red
    $boxIsoInput = $null
}

if ($null -eq $boxIsoInput) {
    do {
        $boxPrompt = if ($defaultBoxIso) {
            "[4/11] Box ISO (default: $defaultBoxIso | Enter to keep)"
        } else {
            "[4/11] Box ISO (e.g. 400, 500)"
        }
        $boxIsoInput = (Read-Host $boxPrompt).Trim()
        if ([string]::IsNullOrWhiteSpace($boxIsoInput) -and $defaultBoxIso) {
            $boxIsoInput = $defaultBoxIso
        }
        if ($boxIsoInput -notmatch '^\d+$') {
            Write-Host "   Please enter a numeric Box ISO (e.g. 400)." -ForegroundColor Red
        }
    } until ($boxIsoInput -match '^\d+$')
}

# [5] Shot EI
$isoInput = if ($ISO) { $ISO.Trim() } else { $null }

if ($isoInput -and ($isoInput -notmatch '^\d+$')) {
    Write-Host "   Invalid -ISO ($ISO). Must be numeric." -ForegroundColor Red
    $isoInput = $null
}

if (-not $isoInput) {
    do {
        $isoPrompt = "[5/11] Shot EI / Metered ISO (default: $boxIsoInput | Enter for box speed)"
        $isoInput = (Read-Host $isoPrompt).Trim()
        if ([string]::IsNullOrWhiteSpace($isoInput)) {
            $isoInput = $boxIsoInput
        }
        if ($isoInput -notmatch '^\d+$') {
            Write-Host "   Please enter a numeric Shot EI / ISO (e.g. 400 or 1600)." -ForegroundColor Red
        }
    } until ($isoInput -match '^\d+$')
}

# Stop delta hint between Box ISO and Shot EI
$suggestedStopHint = ""
$boxNum = [double]$boxIsoInput
$shotNum = [double]$isoInput
if ($boxNum -gt 0 -and $shotNum -gt 0 -and $boxNum -ne $shotNum) {
    $evDelta = [math]::Log($shotNum / $boxNum, 2)
    $roundedDelta = [math]::Round($evDelta, 2)
    $hintDir = if ($evDelta -gt 0) { "under +$roundedDelta stop" } else { "over $roundedDelta stop" }
    $suggestedStopHint = " | vs Box: $hintDir"
}

# [6] Push / Pull
function Normalize-PushPull {
    param([string]$Raw)
    $clean = if ($Raw) { $Raw.Trim() } else { "" }
    if (-not $clean -or $clean -match '^(0|normal|box|n)$') { return "" }
    $isPull = $clean -match 'pull'
    if ($clean -match '([+-]?\d+(?:\.\d+)?)') {
        $val = [double]$matches[1]
        if ($val -eq 0) { return "" }
        $absVal = [math]::Abs($val)
        $absText = if ($absVal % 1 -eq 0) { [string][int]$absVal } else { [string][math]::Round($absVal, 1) }
        if ($isPull -or $val -lt 0) { return "Pull -$absText" }
        return "Push +$absText"
    }
    return ""
}

$pushPullRaw = if ($PSBoundParameters.ContainsKey('PushPull')) { $PushPull } else {
    (Read-Host "[6/11] Push / Pull (e.g. +1, +2, -1 | Enter for Normal$suggestedStopHint)").Trim()
}
$processLabel = Normalize-PushPull -Raw $pushPullRaw

# [7] Dev Process (Optional)
function Normalize-DevProcess {
    param([string]$Raw)
    $clean = if ($Raw) { $Raw.Trim() } else { "" }
    if (-not $clean) { return "" }
    switch ($clean.ToLower()) {
        '1'     { return 'C-41' }
        'c41'   { return 'C-41' }
        'c-41'  { return 'C-41' }
        '2'     { return 'ECN-2' }
        'ecn2'  { return 'ECN-2' }
        'ecn-2' { return 'ECN-2' }
        '3'     { return 'B&W' }
        'bw'    { return 'B&W' }
        'b&w'   { return 'B&W' }
        '4'     { return 'E-6' }
        'e6'    { return 'E-6' }
        'e-6'   { return 'E-6' }
        default { return $clean }
    }
}

$devProcessRaw = if ($PSBoundParameters.ContainsKey('DevProcess')) { $DevProcess } else {
    (Read-Host "[7/11] Dev Process (1=C-41, 2=ECN-2, 3=B&W, 4=E-6 or custom e.g. D-76 | Enter to skip)").Trim()
}
$devProcessInput = Normalize-DevProcess -Raw $devProcessRaw

# [8] Camera
$cameraInput = if ($Camera) { $Camera.Trim() } else {
    (Read-Host "[8/11] Camera (e.g. Pentax 17, Praktica FX, Leica M6)").Trim()
}

$cameraMake = ""
$cameraModel = $cameraInput
if ($cameraInput -match '^([^\s]+)\s+(.+)$') {
    $cameraMake = $matches[1]
    $cameraModel = $matches[2]
} elseif ($cameraInput) {
    $cameraMake = $cameraInput
}

# [9] Lens (Optional)
$lens = if ($PSBoundParameters.ContainsKey('Lens')) { $Lens.Trim() } else {
    (Read-Host "[9/11] Lens (e.g. 50mm f/1.8, 25mm F3.5 | Enter to skip)").Trim()
}

# [10] Scanner (Optional, default: Noritsu HS-1800)
function Normalize-Scanner {
    param([string]$Raw)
    $clean = if ($Raw) { $Raw.Trim() } else { "" }
    if (-not $clean) { return 'Noritsu HS-1800' }
    switch ($clean.ToLower()) {
        '0'     { return '' }
        '-'     { return '' }
        'skip'  { return '' }
        '1'     { return 'Noritsu HS-1800' }
        '2'     { return 'Frontier SP-3000' }
        '3'     { return 'Plustek 8200i' }
        default { return $clean }
    }
}

$scannerRaw = if ($PSBoundParameters.ContainsKey('Scanner')) { $Scanner } else {
    (Read-Host "[10/11] Scanner (1=Noritsu HS-1800, 2=Frontier SP-3000, 3=Plustek 8200i, 0=skip | Enter for Noritsu HS-1800)").Trim()
}
$scannerInput = Normalize-Scanner -Raw $scannerRaw

# [11] Artist (Optional)
$artist = if ($PSBoundParameters.ContainsKey('Artist')) { $Artist.Trim() } else {
    (Read-Host "[11/11] Artist / Copyright (Enter to skip)").Trim()
}

# Locate exiftool.exe
$exifToolPath = Join-Path $scriptDir "exiftool.exe"
if (-not (Test-Path -LiteralPath $exifToolPath)) {
    $localExif = Join-Path $PWD.Path "exiftool.exe"
    if (Test-Path -LiteralPath $localExif) {
        $exifToolPath = $localExif
    } elseif (Get-Command "exiftool" -ErrorAction SilentlyContinue) {
        $exifToolPath = "exiftool"
    } else {
        Write-Host "[Error] exiftool.exe not found in script folder or PATH." -ForegroundColor Red
        exit 1
    }
}

Write-Host "`nWriting EXIF metadata to images..." -ForegroundColor Cyan

$counter = 0
foreach ($file in $files) {
    $newTimestamp = $startDate.AddSeconds($counter).ToString("yyyy:MM:dd HH:mm:ss")

    $exifArgs = @(
        "-overwrite_original",
        "-charset", "filename=utf8",
        "-charset", "utf8",
        "-AllDates=$newTimestamp",
        "-FileModifyDate=$newTimestamp",
        "-ISO=$isoInput"
    )

    if ($cameraMake)   { $exifArgs += "-Make=$cameraMake" }
    if ($cameraModel)  { $exifArgs += "-Model=$cameraModel" }
    if ($lens)         { $exifArgs += "-LensModel=$lens"; $exifArgs += "-Lens=$lens" }
    if ($scannerInput) { $exifArgs += "-Software=$scannerInput" }

    if ($filmStock -or $processLabel -or $devProcessInput -or ($boxIsoInput -and $boxIsoInput -ne $isoInput)) {
        $descParts = @()
        if ($filmStock) { $descParts += "Film: $filmStock" }
        if ($isoInput) { $descParts += "EI: $isoInput" }
        if ($boxIsoInput -and $boxIsoInput -ne $isoInput) { $descParts += "Box: $boxIsoInput" }
        if ($devProcessInput) { $descParts += "Dev: $devProcessInput" }
        if ($processLabel) { $descParts += "Process: $processLabel" }
        $desc = $descParts -join " | "
        $exifArgs += "-UserComment=$desc"
        $exifArgs += "-ImageDescription=$desc"
        $exifArgs += "-XMP:Description=$desc"
    }

    if ($artist) {
        $exifArgs += "-Artist=$artist"
        $exifArgs += "-Copyright=$artist"
    }

    & $exifToolPath @exifArgs $file.FullName | Out-Null

    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] [$($file.Name)] -> $newTimestamp | $cameraInput | $filmStock" -ForegroundColor Green
    } else {
        Write-Host "[ERR] [$($file.Name)] Failed to write EXIF" -ForegroundColor Red
    }
    $counter++
}

Write-Host "`nDone! Updated $counter file(s)." -ForegroundColor Cyan

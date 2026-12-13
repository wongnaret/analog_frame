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

# ตั้งค่า Console Encoding ให้รองรับ UTF-8 ภาษาไทย
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = if ($PSScriptRoot) { $PSScriptRoot } else { $PWD.Path }

if (-not $FolderName) {
    Write-Host "`n=== เลือกระบุโฟลเดอร์รูปภาพ ===" -ForegroundColor Cyan
    
    # แสดงโฟลเดอร์ที่มีในไดเรกทอรีปัจจุบันเพื่อความสะดวก
    $subDirs = @(Get-ChildItem -LiteralPath $scriptDir -Directory | 
        Where-Object { $_.Name -ne 'exiftool_files' } | 
        Select-Object -ExpandProperty Name)
    if ($subDirs.Count -gt 0) {
        Write-Host "โฟลเดอร์ที่พบในตำแหน่งนี้:" -ForegroundColor Gray
        foreach ($dirName in $subDirs) {
            Write-Host "  - $dirName" -ForegroundColor Gray
        }
        Write-Host ""
    }

    $FolderName = Read-Host "ระบุชื่อโฟลเดอร์ย่อย (เช่น 4140_ILLFORD_HP5_Plus_400-EddWedding_1)"
}

if ([string]::IsNullOrWhiteSpace($FolderName)) {
    Write-Host "[Error] ไม่ได้ระบุโฟลเดอร์" -ForegroundColor Red
    exit 1
}

$cleanFolder = $FolderName.Trim().Trim('"', "'").TrimEnd('\', '/')

# ตรวจสอบและดึงตำแหน่งโฟลเดอร์รูปภาพ
if ([System.IO.Path]::IsPathRooted($cleanFolder) -and (Test-Path -LiteralPath $cleanFolder)) {
    $targetPath = (Get-Item -LiteralPath $cleanFolder).FullName
} elseif (Test-Path -LiteralPath (Join-Path $scriptDir $cleanFolder)) {
    $targetPath = (Get-Item -LiteralPath (Join-Path $scriptDir $cleanFolder)).FullName
} elseif (Test-Path -LiteralPath (Join-Path $PWD.Path $cleanFolder)) {
    $targetPath = (Get-Item -LiteralPath (Join-Path $PWD.Path $cleanFolder)).FullName
} else {
    Write-Host "[Error] ไม่พบโฟลเดอร์: $FolderName" -ForegroundColor Red
    exit 1
}

# ค้นหาไฟล์รูปภาพ
$files = @(Get-ChildItem -LiteralPath $targetPath -File | 
    Where-Object { $_.Extension -match '^\.(jpe?g|png|tiff?)$' } | 
    Sort-Object Name)

if ($files.Count -eq 0) {
    Write-Host "[Warning] ไม่พบไฟล์รูปภาพในโฟลเดอร์ [$targetPath]" -ForegroundColor Yellow
    exit 0
}

Write-Host "`nพบรูปภาพทั้งหมด $($files.Count) รูป ในโฟลเดอร์ [$targetPath]`n" -ForegroundColor Green

# สอบถามข้อมูล EXIF ทีละขั้นตอน
Write-Host "--- ระบุข้อมูลสำหรับเขียนลง EXIF ---" -ForegroundColor Cyan

# [1] วันที่ถ่าย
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
        Write-Host "   รูปแบบวันที่จากพารามิเตอร์ไม่ถูกต้อง ($Date) ต้องเป็น YYYY-MM-DD" -ForegroundColor Red
        $Date = $null
    }
}

if (-not $Date) {
    do {
        $dateInput = (Read-Host "[1/11] วันที่ถ่ายภาพ (Format: YYYY-MM-DD เช่น 2026-09-13)").Trim()
        $isValidDate = [datetime]::TryParseExact(
            $dateInput, 
            $dateFormats, 
            [System.Globalization.CultureInfo]::InvariantCulture, 
            [System.Globalization.DateTimeStyles]::None, 
            [ref]$parsedDate
        )
        if (-not $isValidDate) {
            Write-Host "   รูปแบบวันที่ไม่ถูกต้อง กรุณากรอกแบบ YYYY-MM-DD (เช่น 2026-09-13)" -ForegroundColor Red
        }
    } until ($isValidDate)
}

# [2] เวลาเริ่มต้น
$parsedTime = [timespan]::Zero
$isValidTime = $false

if ($Time) {
    $timeInput = $Time.Trim()
    if ($timeInput -match '^\d{1,2}:\d{2}$') { $timeInput += ":00" }
    $isValidTime = [timespan]::TryParse($timeInput, [ref]$parsedTime)
    if (-not $isValidTime) {
        Write-Host "   รูปแบบเวลาจากพารามิเตอร์ไม่ถูกต้อง ($Time)" -ForegroundColor Red
        $Time = $null
    }
}

if (-not $Time) {
    do {
        $timeInput = (Read-Host "[2/11] เวลาเริ่มต้นของรูปแรก (Format: HH:mm:ss หรือ HH:mm เช่น 14:30:00 | กด Enter เพื่อใช้ 12:00:00)").Trim()
        if ([string]::IsNullOrWhiteSpace($timeInput)) {
            $parsedTime = [timespan]::FromHours(12)
            $isValidTime = $true
        } else {
            if ($timeInput -match '^\d{1,2}:\d{2}$') { $timeInput += ":00" }
            $isValidTime = [timespan]::TryParse($timeInput, [ref]$parsedTime)
            if (-not $isValidTime) {
                Write-Host "   รูปแบบเวลาไม่ถูกต้อง กรุณากรอกแบบ HH:mm หรือ HH:mm:ss" -ForegroundColor Red
            }
        }
    } until ($isValidTime)
}

$startDate = $parsedDate.Date.Add($parsedTime)

# [3] ฟิล์มที่ใช้
$filmStock = if ($Film) { $Film.Trim() } else { 
    (Read-Host "[3/11] รุ่นฟิล์ม (เช่น Ilford HP5 Plus 400, Kodak Vision3 500T AHU)").Trim() 
}

# ตรวจสอบ Box ISO เริ่มต้นจากชื่อฟิล์ม (ถ้ามี)
$defaultBoxIso = if ($filmStock -match '\b(\d{2,4})\b') { $matches[1] } else { "400" }

# [4] Box ISO ของฟิล์ม
$boxIsoInput = if ($PSBoundParameters.ContainsKey('BoxISO')) { $BoxISO.Trim() } else { $null }
if ($boxIsoInput -and ($boxIsoInput -notmatch '^\d+$')) {
    Write-Host "   ค่า BoxISO จากพารามิเตอร์ไม่ถูกต้อง ($BoxISO) ต้องเป็นตัวเลข" -ForegroundColor Red
    $boxIsoInput = $null
}

if ($null -eq $boxIsoInput) {
    do {
        $boxPrompt = if ($defaultBoxIso) {
            "[4/11] Box ISO หน้ากล่องฟิล์ม (ค่าเริ่มต้น: $defaultBoxIso | กด Enter เพื่อใช้ค่านี้)"
        } else {
            "[4/11] Box ISO หน้ากล่องฟิล์ม (เช่น 400, 500)"
        }
        $boxIsoInput = (Read-Host $boxPrompt).Trim()
        if ([string]::IsNullOrWhiteSpace($boxIsoInput) -and $defaultBoxIso) {
            $boxIsoInput = $defaultBoxIso
        }
        if ($boxIsoInput -notmatch '^\d+$') {
            Write-Host "   กรุณากรอกตัวเลข Box ISO เช่น 400" -ForegroundColor Red
        }
    } until ($boxIsoInput -match '^\d+$')
}

# [5] Shot EI (ISO ที่ตั้งถ่ายจริง)
$isoInput = if ($ISO) { $ISO.Trim() } else { $null }

if ($isoInput -and ($isoInput -notmatch '^\d+$')) {
    Write-Host "   ค่า ISO จากพารามิเตอร์ไม่ถูกต้อง ($ISO) ต้องเป็นตัวเลข" -ForegroundColor Red
    $isoInput = $null
}

if (-not $isoInput) {
    do {
        $isoPrompt = "[5/11] Shot EI / ISO ที่ตั้งถ่ายจริง (ค่าเริ่มต้น: $boxIsoInput | กด Enter หากถ่ายตรง Box Speed)"
        $isoInput = (Read-Host $isoPrompt).Trim()
        if ([string]::IsNullOrWhiteSpace($isoInput)) {
            $isoInput = $boxIsoInput
        }
        if ($isoInput -notmatch '^\d+$') {
            Write-Host "   กรุณากรอกตัวเลข EI / ISO เช่น 400 หรือ 1600" -ForegroundColor Red
        }
    } until ($isoInput -match '^\d+$')
}

# คำนวณส่วนต่าง stop ระหว่าง Box ISO กับ Shot EI สำหรับแนะนำ Push/Pull
$suggestedStopHint = ""
$boxNum = [double]$boxIsoInput
$shotNum = [double]$isoInput
if ($boxNum -gt 0 -and $shotNum -gt 0 -and $boxNum -ne $shotNum) {
    $evDelta = [math]::Log($shotNum / $boxNum, 2)
    $roundedDelta = [math]::Round($evDelta, 2)
    $hintDir = if ($evDelta -gt 0) { "under +$roundedDelta stop" } else { "over $roundedDelta stop" }
    $suggestedStopHint = " | ต่างจาก Box: $hintDir"
}

# [6] Push / Pull ตอนล้าง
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
    (Read-Host "[6/11] Push / Pull ตอนล้าง (เช่น +1, +2, -1 | กด Enter หากล้างปกติ Normal$suggestedStopHint)").Trim()
}
$processLabel = Normalize-PushPull -Raw $pushPullRaw

# [7] น้ำยาล้าง / Dev Process (Optional)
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
    (Read-Host "[7/11] น้ำยาล้าง / Dev Process (1=C-41, 2=ECN-2, 3=B&W, 4=E-6 หรือพิมพ์เอง เช่น D-76 | กด Enter เพื่อข้าม)").Trim()
}
$devProcessInput = Normalize-DevProcess -Raw $devProcessRaw

# [8] กล้อง
$cameraInput = if ($Camera) { $Camera.Trim() } else {
    (Read-Host "[8/11] กล้องที่ใช้ (เช่น Pentax 17, Praktica FX, Leica M6)").Trim()
}

$cameraMake = ""
$cameraModel = $cameraInput
if ($cameraInput -match '^([^\s]+)\s+(.+)$') {
    $cameraMake = $matches[1]
    $cameraModel = $matches[2]
} elseif ($cameraInput) {
    $cameraMake = $cameraInput
}

# [9] เลนส์ (Optional)
$lens = if ($PSBoundParameters.ContainsKey('Lens')) { $Lens.Trim() } else {
    (Read-Host "[9/11] เลนส์ที่ใช้ (เช่น 50mm f/1.8, 25mm F3.5 | กด Enter หากไม่ระบุ)").Trim()
}

# [10] เครื่องสแกน / Scanner (Optional, default: Noritsu HS-1800)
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
    (Read-Host "[10/11] เครื่องสแกน / Scanner (1=Noritsu HS-1800, 2=Frontier SP-3000, 3=Plustek 8200i, 0=ข้าม | กด Enter ใช้ Noritsu HS-1800)").Trim()
}
$scannerInput = Normalize-Scanner -Raw $scannerRaw

# [11] ช่างภาพ / Artist (Optional)
$artist = if ($PSBoundParameters.ContainsKey('Artist')) { $Artist.Trim() } else {
    (Read-Host "[11/11] ชื่อช่างภาพ / ลิขสิทธิ์ (กด Enter เพื่อข้าม)").Trim()
}

# ค้นหาพาธ exiftool.exe
$exifToolPath = Join-Path $scriptDir "exiftool.exe"
if (-not (Test-Path -LiteralPath $exifToolPath)) {
    $localExif = Join-Path $PWD.Path "exiftool.exe"
    if (Test-Path -LiteralPath $localExif) {
        $exifToolPath = $localExif
    } elseif (Get-Command "exiftool" -ErrorAction SilentlyContinue) {
        $exifToolPath = "exiftool"
    } else {
        Write-Host "[Error] ไม่พบไฟล์ exiftool.exe ในโฟลเดอร์เดียวกับสคริปต์ หรือใน PATH" -ForegroundColor Red
        exit 1
    }
}

Write-Host "`nกำลังเริ่มเขียนข้อมูลลงในไฟล์รูปภาพ..." -ForegroundColor Cyan

# วนลูปอัปเดตไฟล์ทีละรูป (+1 วินาทีต่อรูป)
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
        Write-Host "✓ [$($file.Name)] -> $newTimestamp | $cameraInput | $filmStock" -ForegroundColor Green
    } else {
        Write-Host "✗ [$($file.Name)] เกิดข้อผิดพลาดในการเขียน EXIF" -ForegroundColor Red
    }
    $counter++
}

Write-Host "`nดำเนินการเสร็จสิ้นทั้งหมด $counter ไฟล์!" -ForegroundColor Cyan

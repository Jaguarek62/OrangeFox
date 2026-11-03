param(
    [string]$BrandDirectory = (Join-Path $PSScriptRoot '..\browser\branding\orangefox')
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$BrandDirectory = (Resolve-Path -LiteralPath $BrandDirectory).Path
$regular = [Drawing.Bitmap]::new((Join-Path $PSScriptRoot 'assets\orangefox-master.png'))
$private = [Drawing.Bitmap]::new((Join-Path $PSScriptRoot 'assets\orangefox-private-master.png'))
$utf8 = [Text.UTF8Encoding]::new($false)

function New-IconBitmap([Drawing.Image]$Image, [int]$Width, [int]$Height, [string]$Background = '') {
    $pixelFormat = [Drawing.Imaging.PixelFormat]::Format32bppArgb
    if ($Background) { $pixelFormat = [Drawing.Imaging.PixelFormat]::Format24bppRgb }
    $bitmap = [Drawing.Bitmap]::new($Width, $Height, $pixelFormat)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    try {
        $graphics.Clear([Drawing.Color]::Transparent)
        if ($Background) {
            $graphics.Clear([Drawing.ColorTranslator]::FromHtml($Background))
        }
        $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $scale = [Math]::Min($Width / $Image.Width, $Height / $Image.Height)
        $w = [int][Math]::Round($Image.Width * $scale)
        $h = [int][Math]::Round($Image.Height * $scale)
        $graphics.DrawImage($Image, [Drawing.Rectangle]::new([int](($Width - $w) / 2), [int](($Height - $h) / 2), $w, $h))
    } finally {
        $graphics.Dispose()
    }
    return $bitmap
}

function Get-PngBytes([Drawing.Image]$Image, [int]$Size) {
    $bitmap = New-IconBitmap $Image $Size $Size
    $stream = [IO.MemoryStream]::new()
    try {
        $bitmap.Save($stream, [Drawing.Imaging.ImageFormat]::Png)
        return ,$stream.ToArray()
    } finally {
        $bitmap.Dispose()
        $stream.Dispose()
    }
}

function Get-DibBytes([Drawing.Image]$Image, [int]$Size) {
    $bitmap = New-IconBitmap $Image $Size $Size
    $stream = [IO.MemoryStream]::new()
    $writer = [IO.BinaryWriter]::new($stream)
    $data = $null
    try {
        $writer.Write([int]40)
        $writer.Write([int]$Size)
        $writer.Write([int]($Size * 2))
        $writer.Write([uint16]1)
        $writer.Write([uint16]32)
        $writer.Write([int]0)
        $writer.Write([int]($Size * $Size * 4))
        1..4 | ForEach-Object { $writer.Write([int]0) }
        $data = $bitmap.LockBits([Drawing.Rectangle]::new(0, 0, $Size, $Size), [Drawing.Imaging.ImageLockMode]::ReadOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $maskStride = [int]([Math]::Ceiling($Size / 32.0) * 4)
        $mask = [byte[]]::new($maskStride * $Size)
        for ($y = $Size - 1; $y -ge 0; $y--) {
            $row = [byte[]]::new($Size * 4)
            [Runtime.InteropServices.Marshal]::Copy([IntPtr]::Add($data.Scan0, $y * $data.Stride), $row, 0, $row.Length)
            $writer.Write($row)
            for ($x = 0; $x -lt $Size; $x++) {
                if ($row[$x * 4 + 3] -eq 0) {
                    $index = ($Size - 1 - $y) * $maskStride + [int][Math]::Floor($x / 8)
                    $mask[$index] = $mask[$index] -bor (128 -shr ($x % 8))
                }
            }
        }
        $writer.Write($mask)
        $writer.Flush()
        return ,$stream.ToArray()
    } finally {
        if ($null -ne $data) { $bitmap.UnlockBits($data) }
        $bitmap.Dispose()
        $writer.Dispose()
        $stream.Dispose()
    }
}

function Write-Ico([string]$Path, [Drawing.Image]$Image) {
    $sizes = @(16, 20, 24, 32, 40, 48, 64, 128, 256)
    $frames = @{}
    foreach ($size in $sizes) {
        if ($size -eq 256) { $frames[$size] = Get-PngBytes $Image $size }
        else { $frames[$size] = Get-DibBytes $Image $size }
    }
    $stream = [IO.File]::Create($Path)
    $writer = [IO.BinaryWriter]::new($stream)
    try {
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]$sizes.Count)
        $offset = 6 + 16 * $sizes.Count
        foreach ($size in $sizes) {
            $dimension = [byte]($size % 256)
            $writer.Write($dimension)
            $writer.Write($dimension)
            $writer.Write([byte]0)
            $writer.Write([byte]0)
            $writer.Write([uint16]1)
            $writer.Write([uint16]32)
            $writer.Write([uint32]$frames[$size].Length)
            $writer.Write([uint32]$offset)
            $offset += $frames[$size].Length
        }
        foreach ($size in $sizes) { $writer.Write([byte[]]$frames[$size]) }
    } finally {
        $writer.Dispose()
        $stream.Dispose()
    }
}

function Write-BigEndian([IO.BinaryWriter]$Writer, [int]$Value) {
    $bytes = [BitConverter]::GetBytes($Value)
    [Array]::Reverse($bytes)
    $Writer.Write($bytes)
}

function Write-Icns([string]$Path, [Drawing.Image]$Image) {
    $types = [ordered]@{icp4=16; icp5=32; icp6=64; ic07=128; ic08=256; ic09=512; ic10=1024}
    $chunks = @{}
    $total = 8
    foreach ($type in $types.Keys) {
        $chunks[$type] = Get-PngBytes $Image $types[$type]
        $total += 8 + $chunks[$type].Length
    }
    $stream = [IO.File]::Create($Path)
    $writer = [IO.BinaryWriter]::new($stream)
    try {
        $writer.Write([Text.Encoding]::ASCII.GetBytes('icns'))
        Write-BigEndian $writer $total
        foreach ($type in $types.Keys) {
            $writer.Write([Text.Encoding]::ASCII.GetBytes($type))
            Write-BigEndian $writer (8 + $chunks[$type].Length)
            $writer.Write([byte[]]$chunks[$type])
        }
    } finally {
        $writer.Dispose()
        $stream.Dispose()
    }
}

function Write-Wordmark([string]$Path) {
    $outline = [Drawing.Drawing2D.GraphicsPath]::new()
    $family = [Drawing.FontFamily]::new('Segoe UI')
    try {
        $outline.AddString('OrangeFox', $family, [int][Drawing.FontStyle]::Bold, 52, [Drawing.PointF]::new(0, 0), [Drawing.StringFormat]::GenericTypographic)
        $bounds = $outline.GetBounds()
        $points = $outline.PathPoints
        $types = $outline.PathTypes
        $commands = [Collections.Generic.List[string]]::new()
        for ($i = 0; $i -lt $points.Length; $i++) {
            $kind = $types[$i] -band 7
            $p = $points[$i]
            $position = $p.X.ToString('0.###', [Globalization.CultureInfo]::InvariantCulture) + ',' + $p.Y.ToString('0.###', [Globalization.CultureInfo]::InvariantCulture)
            if ($kind -eq 0) { $commands.Add('M' + $position) }
            elseif ($kind -eq 1) { $commands.Add('L' + $position) }
            elseif ($kind -eq 3) {
                $segment = @($position)
                for ($j = 0; $j -lt 2; $j++) {
                    $i++
                    $p = $points[$i]
                    $segment += $p.X.ToString('0.###', [Globalization.CultureInfo]::InvariantCulture) + ',' + $p.Y.ToString('0.###', [Globalization.CultureInfo]::InvariantCulture)
                }
                $commands.Add('C' + ($segment -join ' '))
            }
            if ($types[$i] -band 128) { $commands.Add('Z') }
        }
        $viewBox = @($bounds.X, $bounds.Y, $bounds.Width, $bounds.Height) | ForEach-Object { $_.ToString('0.###', [Globalization.CultureInfo]::InvariantCulture) }
        $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="48" viewBox="' + ($viewBox -join ' ') + '"><title>OrangeFox</title><path fill="#ff8914" d="' + ($commands -join ' ') + '"/></svg>' + "`n"
        [IO.File]::WriteAllText($Path, $svg, $utf8)
    } finally {
        $outline.Dispose()
        $family.Dispose()
    }
}

try {
    $sizes = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'assets\raster-sizes.json') -Raw | ConvertFrom-Json
    foreach ($entry in $sizes) {
        $image = $regular
        if ($entry.Path -match '(?i)private|pbmode') { $image = $private }
        $background = ''
        $format = [Drawing.Imaging.ImageFormat]::Png
        if ($entry.Path -match '\.bmp$') {
            $background = '#ffffff'
            $format = [Drawing.Imaging.ImageFormat]::Bmp
        } elseif ($entry.Path -match '\.jpg$') {
            $background = '#291709'
            $format = [Drawing.Imaging.ImageFormat]::Jpeg
        } elseif ($entry.Path -eq 'background.png') { $background = '#fff4e4' }
        $bitmap = New-IconBitmap $image $entry.Width $entry.Height $background
        try { $bitmap.Save((Join-Path $BrandDirectory $entry.Path), $format) }
        finally { $bitmap.Dispose() }
    }
    foreach ($name in @('firefox.ico', 'firefox64.ico', 'document.ico', 'document_pdf.ico', 'newtab.ico', 'newwindow.ico')) {
        Write-Ico (Join-Path $BrandDirectory $name) $regular
    }
    Write-Ico (Join-Path $BrandDirectory 'pbmode.ico') $private
    foreach ($name in @('firefox.icns', 'document.icns', 'disk.icns')) {
        Write-Icns (Join-Path $BrandDirectory $name) $regular
    }
    foreach ($size in @(512, 1024)) {
        [IO.File]::WriteAllBytes((Join-Path $BrandDirectory "default$size.png"), (Get-PngBytes $regular $size))
    }
    $png = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $BrandDirectory 'default256.png')))
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="192" height="192" viewBox="0 0 256 256"><title>OrangeFox</title><image width="256" height="256" xlink:href="data:image/png;base64,' + $png + '"/></svg>' + "`n"
    foreach ($name in @('about-logo.svg', 'document_pdf.svg')) {
        [IO.File]::WriteAllText((Join-Path $BrandDirectory "content\$name"), $svg, $utf8)
    }
    foreach ($name in @('about-wordmark.svg', 'firefox-wordmark.svg')) {
        Write-Wordmark (Join-Path $BrandDirectory "content\$name")
    }
    Copy-Item -LiteralPath (Join-Path $BrandDirectory 'firefox.ico') -Destination (Join-Path $PSScriptRoot 'assets\orangefox.ico') -Force
    Copy-Item -LiteralPath (Join-Path $BrandDirectory 'firefox.icns') -Destination (Join-Path $PSScriptRoot 'assets\orangefox.icns') -Force
    Write-Output 'OrangeFox PNG, SVG, ICO, ICNS and installer artwork exported. No browser build was run.'
} finally {
    $regular.Dispose()
    $private.Dispose()
}

Add-Type -AssemblyName System.Drawing

function New-MonetaAsset {
  param([string]$Path, [int]$Size, [bool]$Transparent = $false)

  $bitmap = [System.Drawing.Bitmap]::new($Size, $Size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $blue = [System.Drawing.ColorTranslator]::FromHtml('#315F91')
  $white = [System.Drawing.Color]::White
  $graphics.Clear($(if ($Transparent) { [System.Drawing.Color]::Transparent } else { $blue }))

  $inset = [int]($Size * 0.14)
  $diameter = $Size - 2 * $inset
  $circleBrush = [System.Drawing.SolidBrush]::new($(if ($Transparent) { $blue } else { $white }))
  $graphics.FillEllipse($circleBrush, $inset, $inset, $diameter, $diameter)

  $letterBrush = [System.Drawing.SolidBrush]::new($(if ($Transparent) { $white } else { $blue }))
  $font = [System.Drawing.Font]::new('Segoe UI', [single]($Size * 0.38), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $format = [System.Drawing.StringFormat]::new()
  $format.Alignment = [System.Drawing.StringAlignment]::Center
  $format.LineAlignment = [System.Drawing.StringAlignment]::Center
  $rect = [System.Drawing.RectangleF]::new(0, [single]($Size * -0.01), [single]$Size, [single]$Size)
  $graphics.DrawString('M', $font, $letterBrush, $rect, $format)

  $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $format.Dispose(); $font.Dispose(); $letterBrush.Dispose(); $circleBrush.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}

$images = Join-Path $PSScriptRoot '..\assets\images'
New-MonetaAsset (Join-Path $images 'icon.png') 1024
New-MonetaAsset (Join-Path $images 'splash-icon.png') 512 $true
New-MonetaAsset (Join-Path $images 'favicon.png') 64
New-MonetaAsset (Join-Path $images 'android-icon-foreground.png') 432 $true

$monochrome = [System.Drawing.Bitmap]::new(432, 432)
$monoGraphics = [System.Drawing.Graphics]::FromImage($monochrome)
$monoGraphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$monoGraphics.Clear([System.Drawing.Color]::Transparent)
$monoFont = [System.Drawing.Font]::new('Segoe UI', [single]164, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$monoBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
$monoFormat = [System.Drawing.StringFormat]::new()
$monoFormat.Alignment = [System.Drawing.StringAlignment]::Center
$monoFormat.LineAlignment = [System.Drawing.StringAlignment]::Center
$monoGraphics.DrawString('M', $monoFont, $monoBrush, [System.Drawing.RectangleF]::new(0, 0, 432, 432), $monoFormat)
$monochrome.Save((Join-Path $images 'android-icon-monochrome.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$monoFormat.Dispose(); $monoBrush.Dispose(); $monoFont.Dispose(); $monoGraphics.Dispose(); $monochrome.Dispose()

$background = [System.Drawing.Bitmap]::new(432, 432)
$graphics = [System.Drawing.Graphics]::FromImage($background)
$graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#315F91'))
$background.Save((Join-Path $images 'android-icon-background.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose(); $background.Dispose()

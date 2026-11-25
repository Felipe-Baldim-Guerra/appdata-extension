# Instalador Apdata Ponto — só PowerShell (sem Python).
$ErrorActionPreference = "Stop"

$ProductName = "Apdata Ponto"
$LoginUrl = "https://cliente.apdata.com.br/trimais/apdist/auth/login"
$ScriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$SourceExtension = Join-Path $ScriptRoot "extension"
$TargetRoot = Join-Path $env:LOCALAPPDATA $ProductName
$TargetExtension = Join-Path $TargetRoot "apdata-ponto-extension"

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

function Get-BrowserOptions {
    $roots = @(
        ${env:ProgramFiles},
        ${env:ProgramFiles(x86)},
        $env:LOCALAPPDATA
    ) | Where-Object { $_ -and (Test-Path $_) }

    $defs = @(
        @{ Label = "Google Chrome"; Rel = "Google\Chrome\Application\chrome.exe" },
        @{ Label = "Microsoft Edge"; Rel = "Microsoft\Edge\Application\msedge.exe" },
        @{ Label = "Brave"; Rel = "BraveSoftware\Brave-Browser\Application\brave.exe" },
        @{ Label = "Chromium"; Rel = "Chromium\Application\chrome.exe" }
    )

    $found = New-Object System.Collections.Generic.List[object]
    $seen = New-Object System.Collections.Generic.HashSet[string]

    foreach ($root in $roots) {
        foreach ($def in $defs) {
            $exe = Join-Path $root $def.Rel
            if (-not (Test-Path -LiteralPath $exe)) { continue }
            if ($seen.Contains($exe)) { continue }
            [void]$seen.Add($exe)
            $found.Add([PSCustomObject]@{
                Label = $def.Label
                Path  = $exe
            })
        }
    }
    return $found
}

function Install-ExtensionFiles {
    if (-not (Test-Path -LiteralPath (Join-Path $SourceExtension "manifest.json"))) {
        throw "Pasta 'extension' incompleta ao lado deste instalador."
    }
    if (Test-Path -LiteralPath $TargetExtension) {
        Remove-Item -LiteralPath $TargetExtension -Recurse -Force
    }
    New-Item -ItemType Directory -Path $TargetExtension -Force | Out-Null
    Copy-Item -Path (Join-Path $SourceExtension "*") -Destination $TargetExtension -Recurse -Force
}

function New-AppShortcut {
    param(
        [string]$ShortcutPath,
        [string]$BrowserPath,
        [string]$Arguments,
        [string]$IconPath
    )
    $dir = Split-Path -Parent $ShortcutPath
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($ShortcutPath)
    $shortcut.TargetPath = $BrowserPath
    $shortcut.Arguments = $Arguments
    if (Test-Path -LiteralPath $IconPath) {
        $shortcut.IconLocation = $IconPath
    }
    $shortcut.WorkingDirectory = Split-Path -Parent $BrowserPath
    $shortcut.Save()
}

function Install-ForBrowser {
    param([string]$BrowserPath)

    if (-not (Test-Path -LiteralPath $BrowserPath)) {
        throw "Navegador não encontrado: $BrowserPath"
    }

    Install-ExtensionFiles

    $args = "--load-extension=`"$TargetExtension`" --new-window `"$LoginUrl`""
    $icon = Join-Path $TargetExtension "icons\icon128.png"
    if (-not (Test-Path $icon)) { $icon = $BrowserPath }

    $desktop = [Environment]::GetFolderPath("Desktop")
    $startMenu = [Environment]::GetFolderPath("Programs")
    $paths = @(
        (Join-Path $desktop "$ProductName.lnk"),
        (Join-Path $startMenu "$ProductName.lnk")
    )

    foreach ($lnk in $paths) {
        New-AppShortcut -ShortcutPath $lnk -BrowserPath $BrowserPath -Arguments $args -IconPath $icon
    }

    return $paths
}

function Show-InstallerForm {
    $browsers = Get-BrowserOptions

    $form = New-Object System.Windows.Forms.Form
    $form.Text = "Instalar $ProductName"
    $form.StartPosition = "CenterScreen"
    $form.FormBorderStyle = "FixedDialog"
    $form.MaximizeBox = $false
    $form.MinimizeBox = $false
    $form.ClientSize = New-Object System.Drawing.Size(540, 420)
    $form.BackColor = [System.Drawing.Color]::FromArgb(239, 239, 239)

    $title = New-Object System.Windows.Forms.Label
    $title.Text = "Instalar $ProductName"
    $title.Font = New-Object System.Drawing.Font("Segoe UI", 16, [System.Drawing.FontStyle]::Bold)
    $title.AutoSize = $true
    $title.Location = New-Object System.Drawing.Point(24, 18)
    $form.Controls.Add($title)

    $subtitle = New-Object System.Windows.Forms.Label
    $subtitle.Text = "Escolha o navegador e clique em Instalar.`r`nDepois use o atalho Apdata Ponto."
    $subtitle.Font = New-Object System.Drawing.Font("Segoe UI", 10)
    $subtitle.AutoSize = $false
    $subtitle.Size = New-Object System.Drawing.Size(490, 44)
    $subtitle.Location = New-Object System.Drawing.Point(24, 52)
    $form.Controls.Add($subtitle)

    $browseLabel = New-Object System.Windows.Forms.Label
    $browseLabel.Text = "Qual navegador você usa?"
    $browseLabel.Font = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)
    $browseLabel.ForeColor = [System.Drawing.Color]::FromArgb(31, 143, 58)
    $browseLabel.AutoSize = $true
    $browseLabel.Location = New-Object System.Drawing.Point(24, 104)
    $form.Controls.Add($browseLabel)

    $panel = New-Object System.Windows.Forms.Panel
    $panel.Location = New-Object System.Drawing.Point(24, 130)
    $panel.Size = New-Object System.Drawing.Size(490, 150)
    $panel.AutoScroll = $true
    $form.Controls.Add($panel)

    $selectedPath = $null
    if ($browsers.Count -gt 0) { $selectedPath = $browsers[0].Path }

    if ($browsers.Count -eq 0) {
        $warn = New-Object System.Windows.Forms.Label
        $warn.Text = "Nenhum Chrome, Edge, Brave ou Chromium encontrado."
        $warn.ForeColor = [System.Drawing.Color]::DarkRed
        $warn.AutoSize = $true
        $warn.Location = New-Object System.Drawing.Point(0, 4)
        $panel.Controls.Add($warn)
    }
    else {
        $y = 4
        foreach ($browser in $browsers) {
            $rb = New-Object System.Windows.Forms.RadioButton
            $rb.Text = "$($browser.Label)`r`n$($browser.Path)"
            $rb.AutoSize = $true
            $rb.Width = 460
            $rb.Location = New-Object System.Drawing.Point(0, $y)
            $rb.Tag = $browser.Path
            $rb.Checked = ($browser.Path -eq $selectedPath)
            $rb.Add_CheckedChanged({
                if ($this.Checked) { $script:selectedPath = $this.Tag }
            })
            $panel.Controls.Add($rb)
            $y += 52
        }
    }

    $note = New-Object System.Windows.Forms.Label
    $note.Text = "Importante: abra sempre pelo atalho Apdata Ponto."
    $note.Font = New-Object System.Drawing.Font("Segoe UI", 9)
    $note.ForeColor = [System.Drawing.Color]::FromArgb(80, 80, 80)
    $note.AutoSize = $false
    $note.Size = New-Object System.Drawing.Size(490, 36)
    $note.Location = New-Object System.Drawing.Point(24, 292)
    $form.Controls.Add($note)

    $installBtn = New-Object System.Windows.Forms.Button
    $installBtn.Text = "Instalar"
    $installBtn.Font = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)
    $installBtn.BackColor = [System.Drawing.Color]::FromArgb(31, 143, 58)
    $installBtn.ForeColor = [System.Drawing.Color]::White
    $installBtn.FlatStyle = "Flat"
    $installBtn.Size = New-Object System.Drawing.Size(490, 42)
    $installBtn.Location = New-Object System.Drawing.Point(24, 338)
    $installBtn.Add_Click({
        if (-not $script:selectedPath) {
            [System.Windows.Forms.MessageBox]::Show(
                "Instale o Google Chrome, Edge, Brave ou Chromium e tente novamente.",
                $ProductName,
                "OK",
                "Error"
            ) | Out-Null
            return
        }
        try {
            $shortcuts = Install-ForBrowser -BrowserPath $script:selectedPath
            $list = ($shortcuts | ForEach-Object { "• $_" }) -join "`r`n"
            [System.Windows.Forms.MessageBox]::Show(
                "Instalação concluída.`r`n`r`nExtensão:`r`n$TargetExtension`r`n`r`nAtalhos:`r`n$list`r`n`r`nUse o atalho Apdata Ponto.",
                $ProductName,
                "OK",
                "Information"
            ) | Out-Null
            $open = [System.Windows.Forms.MessageBox]::Show(
                "Abrir o Apdata agora?",
                $ProductName,
                "YesNo",
                "Question"
            )
            if ($open -eq "Yes") {
                Start-Process -FilePath $script:selectedPath -ArgumentList "--load-extension=`"$TargetExtension`"", "--new-window", $LoginUrl
            }
        }
        catch {
            [System.Windows.Forms.MessageBox]::Show(
                "Não foi possível instalar.`r`n`r`n$($_.Exception.Message)",
                $ProductName,
                "OK",
                "Error"
            ) | Out-Null
        }
    })
    $form.Controls.Add($installBtn)

    [void]$form.ShowDialog()
}

Show-InstallerForm
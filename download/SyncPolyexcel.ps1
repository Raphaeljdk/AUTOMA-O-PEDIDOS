# ============================================
# SyncPolyexcel - Agente de Sincronizacao
# Polyexcel Comercio de Plasticos
# ============================================
# Monitora a pasta de rede e envia a planilha
# de pedidos automaticamente para o sistema.
# O painel do Dashboard mostra o status em tempo real.
# ============================================

# Configuracoes
$PASTA_MONITORAR = "\\192.168.202.21\CaminhosSAP\SBO_SHARE\Integracao Arquivos\Suprimentos"
$NOME_ARQUIVO    = "PEDIDOS DE COMPRAS  GERAL"
$URL_SISTEMA     = "https://polyexcel-pedidos.vercel.app"
$LOGIN_USER      = "admin"
$LOGIN_PASS      = "Admin@123"
$SYNC_KEY        = "polyexcel-sync-2024"
$DEBOUNCE_SEC    = 10
$HEARTBEAT_MIN   = 2  # Reporta status a cada X minutos

function Escrever-Log {
    param([string]$Mensagem)
    $timestamp = Get-Date -Format "dd/MM/yyyy HH:mm:ss"
    $linha = "[$timestamp] $Mensagem"
    $cor = if ($Mensagem -match "ERRO|FALHA") { "Red" } elseif ($Mensagem -match "SUCESSO|enviado|sincroniz") { "Green" } else { "Cyan" }
    Write-Host $linha -ForegroundColor $cor
    $linha | Out-File -FilePath "$PSScriptRoot\sync_log.txt" -Append -Encoding UTF8
}

function Reportar-Status {
    param([string]$Status, [string]$Mensagem, [int]$Importados = -1, [int]$Atualizados = -1, [int]$Ignorados = -1, [int]$Emb = -1, [int]$Mpg = -1, [int]$Fornecedores = -1, [string]$Arquivo = "")
    try {
        $body = @{
            status = $Status
            mensagem = $Mensagem
        }
        if ($Importados -ge 0) { $body.importados = $Importados }
        if ($Atualizados -ge 0) { $body.atualizados = $Atualizados }
        if ($Ignorados -ge 0) { $body.ignorados = $Ignorados }
        if ($Emb -ge 0) { $body.emb = $Emb }
        if ($Mpg -ge 0) { $body.mpg = $Mpg }
        if ($Fornecedores -ge 0) { $body.fornecedores = $Fornecedores }
        if ($Arquivo) { $body.arquivo = $Arquivo }
        
        $jsonBody = $body | ConvertTo-Json -Compress
        Invoke-RestMethod -Uri "$URL_SISTEMA/api/sync" -Method POST -Body $jsonBody -ContentType "application/json" -Headers @{ "x-sync-key" = $SYNC_KEY } -ErrorAction SilentlyContinue | Out-Null
    } catch { /* falha silenciosa */ }
}

function Fazer-Login {
    try {
        Escrever-Log "Fazendo login..."
        $body = @{ username = $LOGIN_USER; password = $LOGIN_PASS } | ConvertTo-Json
        $response = Invoke-RestMethod -Uri "$URL_SISTEMA/api/auth/login" -Method POST -Body $body -ContentType "application/json" -SessionVariable sessao -ErrorAction Stop
        $global:SessaoWeb = $sessao
        Escrever-Log "Login OK"
        Reportar-Status -Status "ok" -Mensagem "Agente conectado e monitorando"
        return $true
    } catch {
        Escrever-Log "ERRO ao fazer login: $($_.Exception.Message)"
        Reportar-Status -Status "erro" -Mensagem "Falha no login: $($_.Exception.Message)"
        return $false
    }
}

function Enviar-Planilha {
    param([string]$CaminhoArquivo)
    try {
        $nomeArquivo = Split-Path $CaminhoArquivo -Leaf
        Escrever-Log "Enviando: $nomeArquivo"
        
        # Aguardar arquivo ser liberado
        for ($i = 0; $i -lt 5; $i++) {
            try {
                $stream = [System.IO.File]::Open($CaminhoArquivo, 'Open', 'Read', 'None')
                $stream.Close()
                $stream.Dispose()
                break
            } catch {
                if ($i -ge 4) {
                    Escrever-Log "ERRO: Arquivo aberto no Excel/SAP"
                    Reportar-Status -Status "erro" -Mensagem "Arquivo aberto no Excel/SAP: $nomeArquivo" -Arquivo $nomeArquivo
                    return $false
                }
                Start-Sleep -Seconds 3
            }
        }

        $boundary = [System.Guid]::NewGuid().ToString()
        $fileBytes = [System.IO.File]::ReadAllBytes($CaminhoArquivo)
        $fileEnc = [System.Text.Encoding]::GetEncoding('iso-8859-1').GetString($fileBytes)
        
        $bodyLines = ("--$boundary", "Content-Disposition: form-data; name=\"file\"; filename=\"$nomeArquivo\"", "Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "", $fileEnc, "--$boundary--") -join "`r`n"
        $bodyBytes = [System.Text.Encoding]::GetEncoding('iso-8859-1').GetBytes($bodyLines)

        $response = Invoke-RestMethod -Uri "$URL_SISTEMA/api/import" -Method POST -Body $bodyBytes -ContentType "multipart/form-data; boundary=$boundary" -WebSession $global:SessaoWeb -ErrorAction Stop

        if ($response.success) {
            Escrever-Log "SUCESSO: $($response.importados) novos | $($response.atualizados) atualizados | $($response.emb) EMB | $($response.mpg) MPG"
            Reportar-Status -Status "ok" -Mensagem "SUCESSO: $($response.importados) novos, $($response.atualizados) atualizados" -Importados $response.importados -Atualizados $response.atualizados -Ignorados $response.ignorados -Emb $response.emb -Mpg $response.mpg -Fornecedores $response.fornecedores -Arquivo $nomeArquivo
            
            # Notificacao Windows
            try {
                [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null 2>&1
                $template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
                $textNodes = $template.GetElementsByTagName("text")
                $textNodes.Item(0).AppendChild($template.CreateTextNode("Polyexcel - Sincronizado!")) > $null
                $textNodes.Item(1).AppendChild($template.CreateTextNode("$($response.importados) novos, $($response.atualizados) atualizados")) > $null
                $toast = [Windows.UI.Notifications.ToastNotification]::new($template)
                [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("Polyexcel").Show($toast)
            } catch { }
            return $true
        } else {
            Escrever-Log "ERRO: $($response.error)"
            Reportar-Status -Status "erro" -Mensagem "ERRO na importacao: $($response.error)" -Arquivo $nomeArquivo
            return $false
        }
    } catch {
        Escrever-Log "ERRO ao enviar: $($_.Exception.Message)"
        Reportar-Status -Status "erro" -Mensagem "ERRO de conexao: $($_.Exception.Message)"
        return $false
    }
}

# ============================================
# INICIO
# ============================================
Clear-Host
Write-Host ""
Write-Host "  ============================================" -ForegroundColor DarkCyan
Write-Host "  SyncPolyexcel - Agente de Sincronizacao" -ForegroundColor Cyan
Write-Host "  Polyexcel Comercio de Plasticos" -ForegroundColor DarkGray
Write-Host "  ============================================" -ForegroundColor DarkCyan
Write-Host ""

if (-not (Test-Path $PASTA_MONITORAR)) {
    Escrever-Log "ERRO: Pasta nao encontrada: $PASTA_MONITORAR"
    Escrever-Log "Verifique se esta conectado na rede da empresa."
    Reportar-Status -Status "erro" -Mensagem "Pasta de rede nao encontrada"
    Write-Host ""
    Write-Host "Pressione qualquer tecla para sair..." -ForegroundColor Yellow
    $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
    exit 1
}

Escrever-Log "Pasta: $PASTA_MONITORAR"
Escrever-Log "Arquivo: $NOME_ARQUIVO"
Escrever-Log "Sistema: $URL_SISTEMA"
Escrever-Log ""

# Login
$loginOk = $false
for ($i = 1; $i -le 3; $i++) {
    if (Fazer-Login) { $loginOk = $true; break }
    Escrever-Log "Tentativa $i/3. Aguardando 10s..."
    Start-Sleep -Seconds 10
}
if (-not $loginOk) {
    Write-Host ""
    Write-Host "Pressione qualquer tecla para sair..." -ForegroundColor Yellow
    $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
    exit 1
}

# Heartbeat timer
$heartbeatTimer = [System.Diagnostics.Stopwatch]::StartNew()
$loginTimer = [System.Diagnostics.Stopwatch]::StartNew()

# FileSystemWatcher
$watcher = New-Object System.IO.FileSystemWatcher
$watcher.Path = $PASTA_MONITORAR
$watcher.Filter = "*.xlsx"
$watcher.NotifyFilter = [System.IO.NotifyFilters]::LastWrite -bor [System.IO.NotifyFilters]::FileName -bor [System.IO.NotifyFilters]::Size
$watcher.EnableRaisingEvents = $true

$script:UltimaMudanca = [datetime]::MinValue
$script:TimerDebounce = $null

$acao = {
    param($source, $e)
    $nomeArquivo = $e.Name
    $caminhoCompleto = $e.FullPath
    if ($nomeArquivo -notlike "*$NOME_ARQUIVO*") { return }
    $script:UltimaMudanca = Get-Date
    
    if ($script:TimerDebounce -ne $null) {
        $script:TimerDebounce.Stop()
        $script:TimerDebounce.Dispose()
    }
    
    $script:TimerDebounce = New-Object System.Timers.Timer
    $script:TimerDebounce.Interval = $DEBOUNCE_SEC * 1000
    
    $script:TimerDebounce.add_Elapsed({
        param($ts, $ta)
        if ($loginTimer.Elapsed.TotalMinutes -gt 240) {
            Fazer-Login | Out-Null
            $loginTimer.Restart()
        }
        if (Test-Path $caminhoCompleto) {
            Enviar-Planilha -CaminhoArquivo $caminhoCompleto | Out-Null
        }
        $ts.Stop()
        $ts.Dispose()
    })
    
    $script:TimerDebounce.Start()
    Escrever-Log "Mudanca detectada: $nomeArquivo (aguardando ${DEBOUNCE_SEC}s...)"
}

Register-ObjectEvent $watcher "Changed" -Action $acao | Out-Null
Register-ObjectEvent $watcher "Created" -Action $acao | Out-Null
Register-ObjectEvent $watcher "Renamed" -Action $acao | Out-Null

Escrever-Log ""
Escrever-Log "Monitoramento ATIVO. Aguardando mudancas..."
Escrever-Log "O Dashboard mostra o status em tempo real."
Escrever-Log ""

# Enviar ao iniciar
$arquivoAtual = Get-ChildItem -Path $PASTA_MONITORAR -Filter "*$NOME_ARQUIVO*" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($arquivoAtual) {
    Escrever-Log "Arquivo encontrado: $($arquivoAtual.Name)"
    Enviar-Planilha -CaminhoArquivo $arquivoAtual.FullName | Out-Null
} else {
    Escrever-Log "Nenhum arquivo '$NOME_ARQUIVO' encontrado. Aguardando..."
}

# Loop principal
try {
    while ($true) {
        Start-Sleep -Seconds 10
        
        # Heartbeat
        if ($heartbeatTimer.Elapsed.TotalMinutes -ge $HEARTBEAT_MIN) {
            Reportar-Status -Status "ok" -Mensagem "Agente ativo - monitorando pasta"
            $heartbeatTimer.Restart()
        }
        
        # Re-login
        if ($loginTimer.Elapsed.TotalMinutes -gt 240) {
            Escrever-Log "Re-login automatico..."
            Fazer-Login | Out-Null
            $loginTimer.Restart()
        }
    }
} catch [System.Management.Automation.PipelineStoppedException] {
    Escrever-Log "Script encerrado."
    Reportar-Status -Status "erro" -Mensagem "Agente desconectado pelo usuario"
} catch {
    Escrever-Log "ERRO: $($_.Exception.Message)"
}

$watcher.EnableRaisingEvents = $false
$watcher.Dispose()
if ($script:TimerDebounce) { $script:TimerDebounce.Dispose() }
Escrever-Log "Sync encerrado."

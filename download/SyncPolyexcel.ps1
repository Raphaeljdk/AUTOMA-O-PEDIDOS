# ============================================
# SyncPolyexcel - Sincronizador Automatico
# Polyexcel Comercio de Plasticos
# ============================================
# 
# Monitora a pasta de rede e envia a planilha
# de pedidos automaticamente para o sistema.
#
# COMO USAR:
#   1. Clique com o direito no arquivo "INICIAR_SYNC.bat" > Executar como Administrador
#   2. Deixe a janela aberta (pode minimizar)
#   3. Sempre que a planilha for salva, o sistema atualiza automaticamente
#
# ============================================

# Configuracoes
$PASTA_MONITORAR = "\\192.168.202.21\CaminhosSAP\SBO_SHARE\Integração Arquivos\Suprimentos"
$NOME_ARQUIVO    = "PEDIDOS DE COMPRAS  GERAL"
$URL_SISTEMA     = "https://polyexcel-pedidos.vercel.app"
$LOGIN_USER      = "admin"
$LOGIN_PASS      = "Admin@123"
$DEBOUNCE_SEC    = 10  # Espera X segundos apos a ultima mudanca antes de enviar

# ============================================
# FUNCOES
# ============================================

function Escrever-Log {
    param([string]$Mensagem)
    $timestamp = Get-Date -Format "dd/MM/yyyy HH:mm:ss"
    $linha = "[$timestamp] $Mensagem"
    Write-Host $linha -ForegroundColor $(if ($Mensagem -match "ERRO|FALHA") { "Red" } elseif ($Mensagem -match "SUCESSO|enviado|atualiz") { "Green" } else { "Cyan" })
    $linha | Out-File -FilePath "$PSScriptRoot\sync_log.txt" -Append -Encoding UTF8
}

function Fazer-Login {
    param([string]$Url, [string]$User, [string]$Pass)
    try {
        Escrever-Log "Fazendo login no sistema..."
        $body = @{ username = $User; password = $Pass } | ConvertTo-Json
        $response = Invoke-RestMethod -Uri "$Url/api/auth/login" -Method POST -Body $body -ContentType "application/json" -SessionVariable sessao -ErrorAction Stop
        $global:SessaoWeb = $sessao
        Escrever-Log "Login realizado com sucesso como $User"
        return $true
    } catch {
        Escrever-Log "ERRO ao fazer login: $($_.Exception.Message)"
        return $false
    }
}

function Enviar-Planilha {
    param([string]$CaminhoArquivo, [string]$Url)
    try {
        $nomeArquivo = Split-Path $CaminhoArquivo -Leaf
        Escrever-Log "Enviando arquivo: $nomeArquivo"
        
        # Verificar se o arquivo ainda esta aberto/locked
        $tentativas = 0
        $maxTentativas = 5
        do {
            try {
                $stream = [System.IO.File]::Open($CaminhoArquivo, 'Open', 'Read', 'None')
                $stream.Close()
                $stream.Dispose()
                break
            } catch {
                $tentativas++
                if ($tentativas -ge $maxTentativas) {
                    Escrever-Log "ERRO: Arquivo ainda esta aberto no Excel/SAP. Aguardando..."
                    return $false
                }
                Start-Sleep -Seconds 3
            }
        } while ($tentativas -lt $maxTentativas)

        # Enviar via multipart/form-data
        $boundary = [System.Guid]::NewGuid().ToString()
        $fileBytes = [System.IO.File]::ReadAllBytes($CaminhoArquivo)
        $fileEnc = [System.Text.Encoding]::GetEncoding('iso-8859-1').GetString($fileBytes)
        
        $bodyLines = (
            "--$boundary",
            "Content-Disposition: form-data; name=\"file\"; filename=\"$nomeArquivo\"",
            "Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "",
            $fileEnc,
            "--$boundary--"
        ) -join "`r`n"
        
        $bodyBytes = [System.Text.Encoding]::GetEncoding('iso-8859-1').GetBytes($bodyLines)
        
        $headers = @{
            "Content-Type" = "multipart/form-data; boundary=$boundary"
        }

        $response = Invoke-RestMethod `
            -Uri "$Url/api/import" `
            -Method POST `
            -Body $bodyBytes `
            -ContentType "multipart/form-data; boundary=$boundary" `
            -WebSession $global:SessaoWeb `
            -ErrorAction Stop

        if ($response.success) {
            Escrever-Log "SUCESSO: $($response.importados) novos | $($response.atualizados) atualizados | $($response.emb) EMB | $($response.mpg) MPG | $($response.fornecedores) fornecedores"
            
            # Notificacao do Windows
            try {
                [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null 2>&1
                $template = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
                $textNodes = $template.GetElementsByTagName("text")
                $textNodes.Item(0).AppendChild($template.CreateTextNode("Polyexcel - Pedidos Sincronizados!")) > $null
                $textNodes.Item(1).AppendChild($template.CreateTextNode("$($response.importados) novos, $($response.atualizados) atualizados")) > $null
                $toast = [Windows.UI.Notifications.ToastNotification]::new($template)
                [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("Polyexcel").Show($toast)
            } catch {
                # Notificacao opcional - falha silenciosa
            }
            
            return $true
        } else {
            Escrever-Log "ERRO: $($response.error)"
            return $false
        }
    } catch {
        Escrever-Log "ERRO ao enviar planilha: $($_.Exception.Message)"
        return $false
    }
}

# ============================================
# PROGRAMA PRINCIPAL
# ============================================

Clear-Host
Write-Host ""
Write-Host "  ============================================" -ForegroundColor DarkCyan
Write-Host "  SyncPolyexcel - Sincronizador Automatico" -ForegroundColor Cyan
Write-Host "  Polyexcel Comercio de Plasticos" -ForegroundColor DarkGray
Write-Host "  ============================================" -ForegroundColor DarkCyan
Write-Host ""

# Verificar se a pasta existe
if (-not (Test-Path $PASTA_MONITORAR)) {
    Escrever-Log "ERRO: Pasta nao encontrada: $PASTA_MONITORAR"
    Escrever-Log "Verifique se voce esta conectado na rede da empresa."
    Write-Host ""
    Write-Host "Pressione qualquer tecla para sair..." -ForegroundColor Yellow
    $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
    exit 1
}

Escrever-Log "Pasta monitorada: $PASTA_MONITORAR"
Escrever-Log "Arquivo: $NOME_ARQUIVO"
Escrever-Log "Sistema: $URL_SISTEMA"
Escrever-Log ""

# Fazer login
$loginOk = $false
for ($i = 1; $i -le 3; $i++) {
    if (Fazer-Login -Url $URL_SISTEMA -User $LOGIN_USER -Pass $LOGIN_PASS) {
        $loginOk = $true
        break
    }
    Escrever-Log "Tentativa $i de 3. Aguardando 10 segundos..."
    Start-Sleep -Seconds 10
}

if (-not $loginOk) {
    Escrever-Log "FALHA: Nao foi possivel fazer login apos 3 tentativas."
    Write-Host ""
    Write-Host "Pressione qualquer tecla para sair..." -ForegroundColor Yellow
    $null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")
    exit 1
}

# Re-login automatico a cada 4 horas
$loginTimer = [System.Diagnostics.Stopwatch]::StartNew()
$LOGIN_REFRESH_MIN = 240

# ============================================
# MONITORAR PASTA COM FILESYSTEMWATCHER
# ============================================

$watcher = New-Object System.IO.FileSystemWatcher
$watcher.Path = $PASTA_MONITORAR
$watcher.Filter = "*.xlsx"
$watcher.NotifyFilter = [System.IO.NotifyFilters]::LastWrite -bor [System.IO.NotifyFilters]::FileName -bor [System.IO.NotifyFilters]::Size
$watcher.EnableRaisingEvents = $true

# Debounce: evitar enviar multiplas vezes
$script:UltimaMudanca = [datetime]::MinValue
$script:TimerDebounce = $null

$acao = {
    param($source, $e)
    
    $nomeArquivo = $e.Name
    $caminhoCompleto = $e.FullPath
    
    # Verificar se e o arquivo certo
    if ($nomeArquivo -notlike "*$NOME_ARQUIVO*") {
        return
    }
    
    $agora = Get-Date
    $script:UltimaMudanca = $agora
    
    # Cancelar timer anterior se existir
    if ($script:TimerDebounce -ne $null) {
        $script:TimerDebounce.Stop()
        $script:TimerDebounce.Dispose()
    }
    
    # Criar novo timer para debounce
    $script:TimerDebounce = New-Object System.Timers.Timer
    $script:TimerDebounce.Interval = $DEBOUNCE_SEC * 1000
    
    # Registrar evento do timer
    $script:TimerDebounce.add_Elapsed({
        param($timerSource, $timerArgs)
        
        # Verificar se precisa re-login
        if ($loginTimer.Elapsed.TotalMinutes -gt $LOGIN_REFRESH_MIN) {
            Escrever-Log "Re-fazendo login (sessao expirada)..."
            Fazer-Login -Url $URL_SISTEMA -User $LOGIN_USER -Pass $LOGIN_PASS | Out-Null
            $loginTimer.Restart()
        }
        
        # Verificar se o arquivo existe
        if (Test-Path $caminhoCompleto) {
            Enviar-Planilha -CaminhoArquivo $caminhoCompleto -Url $URL_SISTEMA | Out-Null
        } else {
            Escrever-Log "Arquivo nao encontrado: $caminhoCompleto"
        }
        
        $timerSource.Stop()
        $timerSource.Dispose()
    })
    
    $script:TimerDebounce.Start()
    Escrever-Log "Mudanca detectada: $nomeArquivo (aguardando ${DEBOUNCE_SEC}s para enviar...)"
}

# Registrar eventos
Register-ObjectEvent $watcher "Changed" -Action $acao | Out-Null
Register-ObjectEvent $watcher "Created" -Action $acao | Out-Null
Register-ObjectEvent $watcher "Renamed" -Action $acao | Out-Null

Escrever-Log ""
Escrever-Log "Monitoramento ATIVO. Aguardando mudancas na planilha..."
Escrever-Log "(A janela pode ser minimizada - nao feche!)"
Escrever-Log ""

# Tentar enviar ao iniciar (se o arquivo ja existe)
$arquivoAtual = Get-ChildItem -Path $PASTA_MONITORAR -Filter "*$NOME_ARQUIVO*" -ErrorAction SilentlyContinue | Select-Object -First 1
if ($arquivoAtual) {
    Escrever-Log "Arquivo encontrado ao iniciar: $($arquivoAtual.Name)"
    Enviar-Planilha -CaminhoArquivo $arquivoAtual.FullName -Url $URL_SISTEMA | Out-Null
} else {
    Escrever-Log "Nenhum arquivo '$NOME_ARQUIVO' encontrado na pasta. Aguardando..."
}

# Manter rodando
try {
    while ($true) {
        Start-Sleep -Seconds 5
        
        # Re-login periodico
        if ($loginTimer.Elapsed.TotalMinutes -gt $LOGIN_REFRESH_MIN) {
            Escrever-Log "Re-fazendo login automaticamente..."
            Fazer-Login -Url $URL_SISTEMA -User $LOGIN_USER -Pass $LOGIN_PASS | Out-Null
            $loginTimer.Restart()
        }
    }
} catch [System.Management.Automation.PipelineStoppedException] {
    Escrever-Log "Script encerrado pelo usuario."
} catch {
    Escrever-Log "ERRO inesperado: $($_.Exception.Message)"
}

# Limpeza
$watcher.EnableRaisingEvents = $false
$watcher.Dispose()
if ($script:TimerDebounce) { $script:TimerDebounce.Dispose() }
Escrever-Log "Sync encerrado."

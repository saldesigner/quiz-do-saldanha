# Ícone do Quiz do Saldanha ao lado do relógio do Windows, enquanto o jogo está ligado.
# Abre a tela grande, mostra o endereço dos celulares e desliga o jogo.
# Fecha sozinho quando o jogo (o processo com o PID recebido) termina.
param(
  [Parameter(Mandatory)] [string] $Icone,
  [Parameter(Mandatory)] [string] $Endereco,
  [string] $Celulares = '',
  [Parameter(Mandatory)] [int] $Jogo,
  [switch] $PrimeiraVez,
  [string] $Atualizado = ''
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$nome = 'Quiz do Saldanha'
$contexto = New-Object System.Windows.Forms.ApplicationContext
$icone = New-Object System.Windows.Forms.NotifyIcon
$icone.Icon = New-Object System.Drawing.Icon($Icone)
$icone.Text = "$nome está ligado"

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$abrir = $menu.Items.Add('Abrir a tela grande')
$abrir.Font = New-Object System.Drawing.Font($abrir.Font, [System.Drawing.FontStyle]::Bold)
$abrir.add_Click({ Start-Process $Endereco })
if ($Celulares) {
  $info = $menu.Items.Add("Celulares: $Celulares")
  $info.Enabled = $false
}
[void] $menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$desligar = $menu.Items.Add("Desligar o $nome")
$desligar.add_Click({
  $icone.Visible = $false
  $contexto.ExitThread()
})
$icone.ContextMenuStrip = $menu
$icone.add_DoubleClick({ Start-Process $Endereco })
$icone.add_BalloonTipClicked({ Start-Process $Endereco })
$icone.Visible = $true

if ($Atualizado) {
  $icone.ShowBalloonTip(8000, "$nome atualizado!", "Agora você está na versão $Atualizado.", 'Info')
} elseif ($PrimeiraVez) {
  $icone.ShowBalloonTip(10000, "$nome instalado!", 'O atalho ficou na área de trabalho. Para desligar o jogo, clique com o botão direito neste ícone.', 'Info')
} else {
  $icone.ShowBalloonTip(6000, "$nome está ligado", 'Para desligar o jogo, clique com o botão direito neste ícone.', 'Info')
}

# Se o jogo terminar por outro motivo, o ícone some junto.
$relogio = New-Object System.Windows.Forms.Timer
$relogio.Interval = 2000
$relogio.add_Tick({
  if (-not (Get-Process -Id $Jogo -ErrorAction SilentlyContinue)) {
    $icone.Visible = $false
    $contexto.ExitThread()
  }
})
$relogio.Start()

[System.Windows.Forms.Application]::Run($contexto)
$relogio.Stop()
$icone.Dispose()

param(
    [string]$Server = "DESKTOP-RIAPIFU\ABD_GRUPO2",
    [string]$User = "sa",
    [string]$Password = ""
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($Password)) {
    $secPwd = Read-Host "Ingresa la contraseña del usuario '$User' en $Server" -AsSecureString
    $BSTR = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPwd)
    $Password = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($BSTR)
}

$scripts = @(
    "01_crear_bd_y_esquemas.sql",
    "02_tablas_y_restricciones.sql",
    "03_datos_iniciales.sql",
    "04_vistas_y_funciones.sql",
    "05_procedimientos_transaccionales.sql",
    "06_integracion_xml_json.sql",
    "07_auditoria_y_triggers.sql",
    "08_seguridad_roles_permisos.sql"
)

$dir = Split-Path -Parent $MyInvocation.MyCommand.Path

foreach ($script in $scripts) {
    $fullPath = Join-Path $dir $script
    Write-Host ">>> Ejecutando $script ..." -ForegroundColor Cyan
    sqlcmd -S $Server -U $User -P $Password -C -i $fullPath
    if ($LASTEXITCODE -ne 0) {
        throw "Error ejecutando $script (exit code $LASTEXITCODE)"
    }
}

Write-Host "`nBase de datos FeriaSeguraDB instalada correctamente en $Server." -ForegroundColor Green

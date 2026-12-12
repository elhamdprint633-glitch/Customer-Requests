$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$title='الحمد برنت | إصلاح إلغاء التثبيت'
$keyPath='Software\Microsoft\Windows\CurrentVersion\Uninstall\ba45ba5c-d847-5c69-a2f6-f59f5d56b965'
$cleanHash='45795ac543dc834c53bf2664002220f516d85c75a45330f5e7d2405ca52acc8c'
$source=Join-Path $PSScriptRoot 'Uninstall Alhamd Print.exe'

function Message($body,$icon='Information') {
    [void][Windows.Forms.MessageBox]::Show($body,$title,'OK',$icon)
}

try {
    $me=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if (!$me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        Start-Process (Join-Path $PSHOME 'powershell.exe') -Verb RunAs -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',('"' + $PSCommandPath + '"'))
        exit
    }
    if ((Get-FileHash -LiteralPath $source).Hash -ne $cleanHash) { throw 'ملف إصلاح إلغاء التثبيت تالف.' }
    $registrations=@()
    foreach ($hive in @('LocalMachine','CurrentUser')) {
        foreach ($view in @('Registry64','Registry32')) {
            $base=[Microsoft.Win32.RegistryKey]::OpenBaseKey($hive,$view)
            try {
                $registration=$base.OpenSubKey($keyPath,$true)
                if (!$registration) { continue }
                $version=[string]$registration.GetValue('DisplayVersion')
                if ($version -notmatch '^10\.0\.0(?:\.0)?$') { $registration.Dispose();continue }
                $location=$registration.GetValue('InstallLocation')
                if (!$location -or ![IO.Path]::IsPathRooted($location)) { $registration.Dispose();continue }
                $location=[IO.Path]::GetFullPath($location)
                if (!(Test-Path -LiteralPath (Join-Path $location 'Alhamd Print.exe') -PathType Leaf) -or
                    !(Test-Path -LiteralPath (Join-Path $location 'resources\app.asar') -PathType Leaf) -or
                    (Test-Path -LiteralPath (Join-Path $location 'portable.flag'))) { $registration.Dispose();continue }
                $registrations+=@{reg=$registration;root=$location;scope=$(if($hive -eq 'LocalMachine'){'/allusers'}else{'/currentuser'})}
            } finally { $base.Dispose() }
        }
    }
    try {
        $locations=@($registrations | ForEach-Object {$_.root} | Select-Object -Unique)
        if ($locations.Count -ne 1) { throw 'تعذّر تحديد نسخة مثبتة واحدة من الحمد برنت في إعدادات ويندوز.' }
        $where=$locations[0]
        $exe=Join-Path $where 'Uninstall Alhamd Print.exe'
        if (!(Test-Path -LiteralPath $exe -PathType Leaf) -or (Get-FileHash -LiteralPath $exe).Hash -ne $cleanHash) {
            $staged=Join-Path $where ('Alhamd-Uninstall-Repair-'+[guid]::NewGuid().ToString('N')+'.tmp')
            try {
                [IO.File]::Copy($source,$staged)
                if ((Get-FileHash -LiteralPath $staged).Hash -ne $cleanHash) { throw 'فشل التحقق من ملف الإزالة.' }
                if (Test-Path -LiteralPath $exe -PathType Leaf) {
                    $backup=Join-Path $where ('Alhamd-Uninstall-Backup-'+[guid]::NewGuid().ToString('N')+'.bak')
                    [IO.File]::Replace($staged,$exe,$backup,$true)
                } else { [IO.File]::Move($staged,$exe) }
            } finally { if([IO.File]::Exists($staged)){[IO.File]::Delete($staged)} }
        }
        foreach ($entry in $registrations) {
            $command='"' + $exe + '" ' + $entry.scope
            $entry.reg.SetValue('UninstallString',$command,[Microsoft.Win32.RegistryValueKind]::String)
            $entry.reg.SetValue('QuietUninstallString',$command+' /S',[Microsoft.Win32.RegistryValueKind]::String)
        }
        $open=[Windows.Forms.MessageBox]::Show('اتصلح أمر إلغاء تثبيت الحمد برنت. تحب تفتح نافذة الإزالة دلوقتي؟',$title,'YesNo','Question')
        if($open -eq 'Yes'){Start-Process -FilePath $exe -ArgumentList $registrations[0].scope -WorkingDirectory $where}
    } finally { foreach ($entry in $registrations) {$entry.reg.Dispose()} }
} catch {
    Message $_.Exception.Message 'Error'
    exit 1
}

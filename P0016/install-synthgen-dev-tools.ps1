# Run in powershell like this:
# Set-ExecutionPolicy Bypass -Scope Process -Force ; .\choco-install-synthgen-dev-tools.ps1

Set-ExecutionPolicy Bypass -Scope Process -Force

if (-not (Get-Command "choco.exe" -ErrorAction SilentlyContinue)) {
	Write-Output "choco not installed??  Let's make it be!"
	[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor 3072
	iex ((New-Object System.Net.WebClient).DownloadString('https://community.chocolatey.org/install.ps1'))
} else {
	Write-Output "choco already installed, w00t"
}


choco install -y deno git putty python

$plink = (Get-Command plink -ErrorAction Ignore)
if ($plink) {
	[Environment]::SetEnvironmentVariable("GIT_SSH", $plink.Source, 2) # 2 = machine, 1 = user, 0 = process
	Write-Output "Setting system environmen variable GIT_SSH to ""$($plink.Source)"""
}

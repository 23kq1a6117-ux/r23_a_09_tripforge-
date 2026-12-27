# Windows PowerShell version of setup.sh.   Usage:  .\setup.ps1        or        .\setup.ps1 54
param([string]$Sdk = "")
$ErrorActionPreference = "Stop"
$Name = "tripforge-app"
if (Test-Path $Name) { Write-Host "Folder $Name already exists. Delete it first."; exit 1 }
$Template = if ($Sdk) { "blank-typescript@sdk-$Sdk" } else { "blank-typescript" }
Write-Host ">> Creating Expo project ($Template)"
npx create-expo-app@latest $Name --template $Template --yes
if ($LASTEXITCODE -ne 0) { Write-Host "Template failed. Try: .\setup.ps1 <sdk number> (see README, section 3)"; exit 1 }
Set-Location $Name
Write-Host ">> Installing libraries that match your SDK"
npx expo install react-native-webview @react-native-async-storage/async-storage expo-secure-store
Write-Host ">> Copying TripForge code"
if (Test-Path src) { Remove-Item src -Recurse -Force }
Copy-Item ..\app-files\src .\src -Recurse
Copy-Item ..\app-files\App.tsx .\App.tsx -Force
Set-Content -Path index.ts -Value "import { registerRootComponent } from 'expo';`nimport App from './App';`nregisterRootComponent(App);"
node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));p.main='index.ts';fs.writeFileSync('package.json',JSON.stringify(p,null,2))"
Write-Host ""
Write-Host "Done. Next:  cd $Name ; npx expo start     (then scan the QR code with Expo Go)"

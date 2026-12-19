$ErrorActionPreference = 'Continue'
Set-Location D:\deepseek\galeforce\android
$bt = 'F:\tools\android-sdk\build-tools\34.0.0'; $aj = 'F:\tools\android-sdk\platforms\android-34\android.jar'; $env:JAVA_HOME = 'F:\tools\jdk-17'; $env:Path = "F:\tools\jdk-17\bin;$bt;$env:Path"
Remove-Item build_tmp -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force build_tmp\gen, build_tmp\classes, build_tmp\dex | Out-Null
& "$bt\aapt2.exe" compile --dir res -o build_tmp\res.zip
& "$bt\aapt2.exe" link -o build_tmp\unsigned.apk -I $aj --manifest AndroidManifest.xml build_tmp\res.zip -A assets --java build_tmp\gen --min-sdk-version 24 --target-sdk-version 34 --version-code 2 --version-name 2.0
& "$env:JAVA_HOME\bin\javac.exe" --release 8 -encoding UTF-8 -nowarn -classpath $aj -d build_tmp\classes src\com\galeforce\racing\MainActivity.java build_tmp\gen\com\galeforce\racing\R.java 2>$null
& "$bt\d8.bat" --release --lib $aj --min-api 24 --output build_tmp\dex build_tmp\classes\com\galeforce\racing\*.class
$py = 'D:\deepseek\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe'
& $py -c "import zipfile; z=zipfile.ZipFile(r'build_tmp\unsigned.apk'); o=zipfile.ZipFile(r'build_tmp\withdex.apk','w',zipfile.ZIP_DEFLATED); [o.writestr(i, z.read(i.filename)) for i in z.infolist()]; o.write(r'build_tmp\dex\classes.dex','classes.dex'); o.close(); z.close()"
& "$bt\zipalign.exe" -f -p 4 build_tmp\withdex.apk build_tmp\aligned.apk
if (-not (Test-Path galeforce.keystore)) { & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -keystore galeforce.keystore -alias galeforce -keyalg RSA -keysize 2048 -validity 10000 -storepass galeforce123 -keypass galeforce123 -dname "CN=GaleForce, O=GaleForce, C=CN" }
& "$bt\apksigner.bat" sign --ks galeforce.keystore --ks-pass pass:galeforce123 --key-pass pass:galeforce123 --out ..\疾风赛车.apk build_tmp\aligned.apk
& "$bt\apksigner.bat" verify ..\疾风赛车.apk
Write-Output "APK SIZE MB: $([Math]::Round((Get-Item ..\疾风赛车.apk).Length / 1MB, 1))"


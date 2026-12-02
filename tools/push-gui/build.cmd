@echo off
rem Builds OmniPush.exe (the window) and OmniPushCli.exe (one line: success or fail) next to this file with the C# compiler that ships with Windows (.NET Framework 4).
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist "%CSC%" set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
"%CSC%" /nologo /target:winexe /optimize+ /codepage:65001 /out:"%~dp0OmniPush.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Xml.dll "%~dp0OmniPush.cs"
"%CSC%" /nologo /target:exe /define:CLI /optimize+ /codepage:65001 /out:"%~dp0OmniPushCli.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Xml.dll "%~dp0OmniPush.cs"

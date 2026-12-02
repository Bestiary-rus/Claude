; Установщик Warden для Windows (NSIS 3, собирается в Linux: см. build.sh).
; Ставит программу в профиль пользователя (без прав администратора), создаёт ярлыки на рабочем столе и в «Пуске».
; Данные приложения лежат отдельно (%APPDATA%\Warden) — ни переустановка, ни удаление их не трогают.
Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

!ifndef VERSION
  !error "передайте -DVERSION=x.y.z"
!endif
!ifndef SRC
  !error "передайте -DSRC=папка_с_программой"
!endif
!ifndef OUTFILE
  !define OUTFILE "Warden-${VERSION}-Setup.exe"
!endif
!define UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\Warden"

Name "Warden"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Warden"
InstallDirRegKey HKCU "Software\Warden" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "Wandemin Company"
ManifestDPIAware true

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1049 "ProductName" "Warden"
VIAddVersionKey /LANG=1049 "CompanyName" "Wandemin Company"
VIAddVersionKey /LANG=1049 "FileDescription" "Установка Warden"
VIAddVersionKey /LANG=1049 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1049 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1049 "LegalCopyright" "© 2026 Wandemin Company"

!define MUI_ICON "build/icon.ico"
!define MUI_UNICON "build/icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "build/welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "build/welcome.bmp"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Установка Warden ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "Сейф для денег, паролей и людей.$\r$\n$\r$\nWarden поставится только для вас — права администратора не нужны. Ваши данные хранятся отдельно от программы и останутся на месте при обновлении и даже при удалении.$\r$\n$\r$\nНажмите «Далее», чтобы продолжить."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Warden.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить Warden"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"

; Warden открыт — просим закрыть (иначе файлы программы заняты)
!macro WAIT_CLOSED
  wait_closed:
  FindWindow $0 "Chrome_WidgetWin_1" "Warden"
  ${If} $0 <> 0
    MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "Warden сейчас открыт. Закройте его и нажмите «Повтор»." IDRETRY wait_closed
    Abort
  ${EndIf}
!macroend

Function .onInit
  !insertmacro WAIT_CLOSED
FunctionEnd

Function un.onInit
  !insertmacro WAIT_CLOSED
FunctionEnd

Section "Warden" SecMain
  SetOutPath "$INSTDIR"
  ; от прошлой версии убираем только файлы самой программы
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\Warden.lnk" "$INSTDIR\Warden.exe" "" "$INSTDIR\Warden.exe" 0 SW_SHOWNORMAL "" "Warden — сейф для денег, паролей и людей"
  CreateShortCut "$SMPROGRAMS\Warden.lnk" "$INSTDIR\Warden.exe" "" "$INSTDIR\Warden.exe" 0 SW_SHOWNORMAL "" "Warden — сейф для денег, паролей и людей"
  WriteRegStr HKCU "Software\Warden" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST}" "DisplayName" "Warden"
  WriteRegStr HKCU "${UNINST}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST}" "Publisher" "Wandemin Company"
  WriteRegStr HKCU "${UNINST}" "DisplayIcon" "$INSTDIR\Warden.exe"
  WriteRegStr HKCU "${UNINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINST}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINST}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINST}" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\Warden.lnk"
  Delete "$SMPROGRAMS\Warden.lnk"
  ; удаляем только файлы, которые поставили (список собран при сборке) — чужие файлы в папке не пострадают
  !include "build/uninstall-files.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNINST}"
  DeleteRegKey HKCU "Software\Warden"
  ; данные (%APPDATA%\Warden) не трогаем: удалить их можно вручную
SectionEnd

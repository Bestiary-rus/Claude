// Доводка Warden.exe после упаковки (без Wine): значок, сведения о файле, «предохранители» Electron.
//   node patch-exe.mjs dist/Warden-win32-x64/Warden.exe build/icon.ico 1.8.1
import fs from 'node:fs';
import * as ResEdit from 'resedit';
import { flipFuses, FuseVersion, FuseV1Options } from '@electron/fuses';

const [exe, icoPath, ver] = process.argv.slice(2);
if (!exe || !icoPath || !ver) { console.error('нужно: exe ico версия'); process.exit(1); }

const pe = ResEdit.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(pe);

// значок: заменяем главную группу значков программы
const icon = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
if (!groups.length) throw new Error('в exe нет значков');
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groups[0].id, groups[0].lang, icon.icons.map(i => i.data));

// сведения о файле (видны в «Свойствах» и в диспетчере задач)
const [a, b, c] = ver.split('.').map(Number);
const vis = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
const vi = vis.length ? vis[0] : ResEdit.Resource.VersionInfo.createEmpty();
vi.setFileVersion(a, b, c || 0, 0, 1033);
vi.setProductVersion(a, b, c || 0, 0, 1033);
const langs = vi.getAllLanguagesForStringValues();
for (const l of (langs.length ? langs : [{ lang: 1033, codepage: 1200 }])) {
  vi.setStringValues(l, {
    FileDescription: 'Warden', ProductName: 'Warden', CompanyName: 'Wandemin Company',
    LegalCopyright: '© 2026 Wandemin Company', OriginalFilename: 'Warden.exe', InternalName: 'Warden',
    FileVersion: ver, ProductVersion: ver,
  });
}
vi.outputToResourceEntries(res.entries);
res.outputResource(pe);
fs.writeFileSync(exe, Buffer.from(pe.generate()));

// «предохранители»: Warden.exe нельзя запустить как Node.js и подключиться к нему отладчиком,
// а код приложения берётся только из app.asar
await flipFuses(exe, {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
});
console.log('Warden.exe: значок, сведения о файле ' + ver + ', предохранители — готово');

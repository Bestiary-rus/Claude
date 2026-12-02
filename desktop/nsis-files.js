// Список файлов программы для деинсталлятора: удаляется ровно то, что поставили.
//   node nsis-files.js dist/Warden-win32-x64 > build/uninstall-files.nsh
const fs = require('fs'), path = require('path');
const root = process.argv[2];
const files = [], dirs = [];
(function walk(d, rel) {
  for (const n of fs.readdirSync(d).sort()) {
    const p = path.join(d, n), r = rel ? rel + '\\' + n : n;
    if (fs.statSync(p).isDirectory()) { dirs.push(r); walk(p, r); } else files.push(r);
  }
})(root, '');
const q = s => '"$INSTDIR\\' + s.replace(/\$/g, '$$$$') + '"';
const out = files.map(f => 'Delete ' + q(f)).concat(dirs.sort((a, b) => b.length - a.length).map(d => 'RMDir ' + q(d)));
process.stdout.write('; собрано nsis-files.js — не править руками\n' + out.join('\n') + '\n');

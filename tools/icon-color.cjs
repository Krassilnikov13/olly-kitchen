const fs = require('node:fs');
const path = require('node:path');
const color = process.argv[2];
if (!['orange', 'burgundy'].includes(color)) {
  console.error('node tools/icon-color.cjs orange | burgundy');
  process.exit(1);
}
const root = path.join(__dirname,'..');
const prefix = color === 'orange' ? '' : 'icons/burgundy/';
for (const size of [180,512,1024]) fs.accessSync(path.join(root,prefix+'icon-'+size+'.png'));
const file = path.join(root,'index.html');
const html = fs.readFileSync(file,'utf8');
let count = 0;
const updated = html.replace(/(["'(])(?:icons\/burgundy\/)?(icon-(?:180|512|1024)\.png\?v=[a-z0-9]+)/g,
  (_,start,asset) => { count++; return start+prefix+asset; });
if (count < 6) throw Error('Ссылки на иконки изменились. Проверьте index.html.');
if (updated !== html) fs.writeFileSync(file,updated);
console.log(color,count);

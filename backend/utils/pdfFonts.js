// Makes PDFKit print Marathi (Devanagari) as well as English. The built-in PDF fonts have no Devanagari, so Marathi text came out as garbage.
// Existing doc.font('Helvetica' | 'Helvetica-Bold') calls are redirected to Mukta (Latin + Devanagari). PDFKit caches its default Helvetica,
// so registering Mukta under the same name does not work; redirecting the font name does. Falls back silently if the font files are missing.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../assets/fonts'), reg = path.join(dir, 'Mukta-Regular.ttf'), bold = path.join(dir, 'Mukta-Bold.ttf');
module.exports = doc => {
  if (!fs.existsSync(reg) || !fs.existsSync(bold)) return doc;
  doc.registerFont('MuktaR', reg); doc.registerFont('MuktaB', bold);
  const orig = doc.font.bind(doc), map = { Helvetica: 'MuktaR', 'Helvetica-Bold': 'MuktaB' };
  doc.font = (name, ...rest) => orig(map[name] || name, ...rest);
  doc.font('Helvetica');
  return doc;
};

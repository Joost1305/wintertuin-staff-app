// Table cards: a menu card for on the table, printed double-sided on A4 and cut to size.
// Front: the dishes on the left, logo, title and drinks on the right. Back: a picture (the greenhouse postcard by default).
// A6 = 4 per A4, A5 = 2 per A4, A4 = 1 per A4 (no cutting). The PDF has crop marks, a 2 mm bleed and prints at 100%,
// so the cut lines land where they should and a small shift between front and back on the printer does not show.
// Landscape cards: dishes left, logo and drinks right. Portrait cards: one column, logo and title on top.
// Settings per card live in card.table: { size, orient, codes, ornament, back, backFit }.
import { isManager, esc, toast, toastError } from './core.js';
import { lang } from './i18n.js';
import { sb } from './data.js';
import { PHOTO_BUCKET } from './config.js';
import { sectionItems, loadScript, mainFonts } from './pages/menucard.js';
import { ALLERGENS } from './pages/menu.js';

const L = (o) => o[lang()] || o.en;
const AL_NL = { gluten: 'Gluten', crustaceans: 'Schaaldieren', eggs: 'Eieren', fish: 'Vis', peanuts: "Pinda's", soy: 'Soja', milk: 'Melk', nuts: 'Noten', celery: 'Selderij',
  mustard: 'Mosterd', sesame: 'Sesam', sulphites: 'Sulfieten', lupin: 'Lupine', molluscs: 'Weekdieren' };
const nlText = (d) => String(d || '').split('\nEN:')[0].trim();
const money = (p) => {
  if (p == null || p === '') return '';
  const n = Number(String(p).replace(',', '.'));
  return Number.isFinite(n) ? String(n.toFixed(2)).replace('.', ',').replace(',00', '') : String(p);
};

export const DEFAULT_BACK = 'img/tafelkaart-kas.jpg';
const BLEED = 2; // mm of background past the cut line, so a cut a hair off never shows white
const MARGIN = 11; // mm around the cards on the sheet: room for the crop marks inside what a printer can print

// sheet in mm for a landscape card, cards across and down; cut: crop marks and bleed. A portrait card turns the sheet.
export const SIZES = {
  a6: { label: 'A6', per: 4, sheet: [297, 210], cols: 2, rows: 2, cut: true },
  a5: { label: 'A5', per: 2, sheet: [210, 297], cols: 1, rows: 2, cut: true },
  a4: { label: 'A4', per: 1, sheet: [297, 210], cols: 1, rows: 1, cut: false },
};
export function cardDims(size, orient = 'landscape') {
  const s = SIZES[size] || SIZES.a6;
  const portrait = orient === 'portrait';
  const sheet = portrait ? [s.sheet[1], s.sheet[0]] : s.sheet;
  const cols = portrait ? s.rows : s.cols; const rows = portrait ? s.cols : s.rows;
  const m = s.cut ? MARGIN : 0; const b = s.cut ? BLEED : 0;
  return { ...s, sheet, cols, rows, portrait, landscape: sheet[0] > sheet[1], m, b, w: (sheet[0] - 2 * m) / cols, h: (sheet[1] - 2 * m) / rows };
}
export function tableSettings(card) {
  const t = card.table || {};
  return { size: SIZES[t.size] ? t.size : 'a6', orient: t.orient === 'portrait' ? 'portrait' : 'landscape', codes: !!t.codes,
    ornament: !t.ornament || t.ornament === 'default' ? 'none' : t.ornament, back: t.back || 'default', backFit: t.backFit === 'cover' ? 'cover' : 'contain' };
}
const ornamentUrl = (st) => (st.ornament === 'none' ? '' : st.ornament);
const backUrl = (st) => (st.back === 'default' ? DEFAULT_BACK : st.back);

// drinks go to the right column, next to the title; a manager can move any section with its checkbox in the editor
const DRINK = /drank|drink|koffie|coffee|thee|tea|fris|wijn|wine|bier|beer|sap|juice|kefir|bubbel/i;
export const tableRight = (sec) => (typeof sec.tableRight === 'boolean' ? sec.tableRight : DRINK.test(`${sec.title || ''} ${sec.cat || ''}`));

const FONTS = `@font-face{font-family:WTSerif;src:url(fonts/young-serif.woff2) format('woff2')}
  @font-face{font-family:WTSans;src:url(fonts/inter-400.woff2) format('woff2');font-weight:400}
  @font-face{font-family:WTSans;src:url(fonts/inter-600.woff2) format('woff2');font-weight:600}
  @font-face{font-family:WTSans;src:url(fonts/inter-400-italic.woff2) format('woff2');font-style:italic}`;

// the font size the card starts at; fitFace makes it smaller when the menu is long
export const startSize = (d) => 10 * Math.pow(Math.max(d.w, d.h) / 297, 0.8) * (d.portrait ? 0.95 : 1);

// The front of one card, with its bleed: a box of (w + 2b) x (h + 2b) mm
export function faceHtml(card, menu, lib, st) {
  const d = cardDims(st.size, st.orient);
  const short = Math.min(d.w, d.h);
  const pad = Math.max(6, short * 0.075);
  const secs = (card.sections || []).map((s) => ({ s, items: sectionItems(s, menu, lib).filter((x) => !x.hidden) })).filter((x) => x.items.length || x.s.title);
  let left = secs.filter((x) => !tableRight(x.s)); let right = secs.filter((x) => tableRight(x.s));
  if (!left.length) { left = right; right = []; }
  const codes = (al) => (st.codes && al && al.length ? `<sup>${al.map((a) => ALLERGENS.indexOf(a) + 1).filter((n) => n > 0).sort((a, b) => a - b).join(' ')}</sup>` : '');
  const sec = (x) => `<div class="tc-sec"><h2>${esc(x.s.title || '')}</h2>${x.s.sub ? `<div class="tc-ssub">${esc(x.s.sub)}</div>` : ''}${x.items.map((it) => `<div class="tc-dish"><div class="t"><span class="n">${esc(it.name)}</span>${codes(it.allergens)}
    ${it.description ? `<div class="d">${esc(nlText(it.description))}</div>` : ''}</div>${card.showPrices && it.price != null && it.price !== '' ? `<div class="p">${esc(money(it.price))}</div>` : ''}</div>`).join('')}</div>`;
  const orn = ornamentUrl(st);
  const css = `${FONTS}
  .tc-face,.tc-face *{box-sizing:border-box}
  .tc-face{width:${d.w + 2 * d.b}mm;height:${d.h + 2 * d.b}mm;padding:${d.b + pad}mm ${d.b + pad * 1.15}mm ${d.b + pad * 0.8}mm;background:#FFFDF0;color:#1C2B24;
    display:flex;flex-direction:column;font:400 ${startSize(d).toFixed(2)}pt/1.32 WTSans,-apple-system,'Segoe UI',Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;overflow:hidden}
  .tc-cols{flex:1;min-height:0;display:grid;grid-template-columns:1.7fr 1fr}
  .tc-left{padding-right:1.8em;overflow:hidden;min-height:0}
  .tc-right{border-left:.6pt solid #A7C4B0;padding-left:1.8em;display:flex;flex-direction:column;overflow:hidden;min-height:0}
  .tc-head{text-align:center;margin-bottom:.4em}
  .tc-head img{width:5.4em;height:auto;display:block;margin:0 auto .45em}
  .tc-face h1{font:400 3.5em/1.05 WTSerif,Georgia,serif;color:#22503F;margin:0}
  .tc-sub{color:#5A6A62;font-size:1.2em;margin-top:.3em}
  .tc-price{font:400 1.5em/1.2 WTSerif,Georgia,serif;color:#22503F;margin-top:.4em}
  .tc-intro{color:#5A6A62;font-size:.95em;margin-top:.4em}
  .tc-sec{margin-top:1.25em}.tc-left .tc-sec:first-child{margin-top:0}
  .tc-face h2{font:400 1.85em/1.15 WTSerif,Georgia,serif;color:#22503F;margin:0 0 .45em;padding-bottom:.25em;background:linear-gradient(#71CE8D,#71CE8D) left bottom/2.4em 1.1pt no-repeat}
  .tc-ssub{color:#5A6A62;font-size:.95em;margin:-.2em 0 .45em}
  .tc-dish{display:flex;gap:1em;align-items:baseline;margin-bottom:.5em}
  .tc-dish .t{flex:1}.tc-dish .n{font-weight:600;font-size:1.28em}
  .tc-dish sup{font-size:.68em;color:#5A6A62;margin-left:.3em}
  .tc-dish .d{color:#5A6A62;font-size:1.1em;margin-top:.05em}
  .tc-dish .p{font:400 1.25em WTSerif,Georgia,serif;white-space:nowrap}
  .tc-note{margin-top:auto;padding-top:.9em;text-align:center;font-style:italic;color:#22503F;font-size:1.02em}
  .tc-foot{text-align:center;color:#5A6A62;font-size:.82em;line-height:1.35;padding-top:.5em}
  .tc-one{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column}
  .tc-one .tc-head{margin-bottom:1.1em}.tc-one .tc-sec:first-of-type{margin-top:0}
  .tc-one .tc-drinks{margin-top:1.1em;padding-top:1em;border-top:.6pt solid #A7C4B0}.tc-one .tc-drinks .tc-sec:first-child{margin-top:0}
  .tc-orn{display:block;height:${(short * 0.12).toFixed(1)}mm;width:auto;margin:.35em auto .15em}`;
  const legend = st.codes ? `<br>Allergenen: ${ALLERGENS.map((a, i) => `${i + 1} ${AL_NL[a]}`).join(', ')}` : '<br>Vragen over allergenen? Vraag het ons.';
  const head = `<div class="tc-head"><img src="img/logo.png" alt="Wintertuin"><h1>${esc(card.title || '')}</h1>${card.subtitle ? `<div class="tc-sub">${esc(card.subtitle)}</div>` : ''}
      ${card.priceLine ? `<div class="tc-price">${esc(card.priceLine)}</div>` : ''}${card.intro ? `<div class="tc-intro">${esc(card.intro)}</div>` : ''}</div>`;
  const note = card.note ? `<div class="tc-note">${esc(card.note)}</div>` : '';
  const body = d.portrait
    ? `<div class="tc-one">${head}${left.map(sec).join('')}${right.length ? `<div class="tc-drinks">${right.map(sec).join('')}</div>` : ''}${note}</div>`
    : `<div class="tc-cols"><div class="tc-left">${left.map(sec).join('')}</div><div class="tc-right">${head}${right.map(sec).join('')}${note}</div></div>`;
  return `<style>${css}</style><div class="tc-face ${d.portrait ? 'portrait' : ''}">${body}
    ${orn ? `<img class="tc-orn" src="${esc(orn)}" alt="" crossorigin="anonymous">` : ''}
    <div class="tc-foot">Wintertuin, Cantonspark Baarn${legend}</div></div>`;
}

// Make the text smaller step by step until both columns fit. ok: false when it still does not fit at the smallest size.
export function fitFace(doc, start) {
  const face = doc.querySelector('.tc-face'); if (!face) return { ok: true, k: start };
  const cols = [...doc.querySelectorAll('.tc-left, .tc-right, .tc-one')];
  const fits = () => cols.every((c) => c.scrollHeight <= c.clientHeight + 1);
  let k = start;
  for (let i = 0; i < 40; i++) {
    face.style.fontSize = `${k.toFixed(2)}pt`;
    if (fits()) return { ok: true, k, shrunk: k < start - 0.01 };
    if (k <= Math.max(5.5, start * 0.62)) break;
    k *= 0.96;
  }
  return { ok: false, k };
}

const frameDoc = (body) => `<!doctype html><html><head><meta charset="utf-8"><base href="${location.href.split('#')[0]}">
  <style>html,body,body *{-webkit-text-size-adjust:none!important;text-size-adjust:none!important}html,body{margin:0;background:transparent}</style></head><body>${body}</body></html>`;
async function ready(fr, html) {
  await new Promise((r) => { fr.onload = r; fr.srcdoc = frameDoc(html); });
  const d = fr.contentDocument;
  try { await Promise.all([...d.fonts].map((f) => f.load().catch(() => null))); await d.fonts.ready; } catch { /* older browsers */ }
  await Promise.all([...d.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = r; im.onerror = r; }))));
  return d;
}

// the back picture as a JPEG for the PDF, on the cream background, cropped (cover) or with a border (contain)
function loadImg(url) {
  return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error(L({ en: 'The back picture did not load', nl: 'De afbeelding voor de achterkant laadt niet' }))); im.src = url; });
}
async function backImage(st, d) {
  const im = await loadImg(backUrl(st));
  const W = d.w + 2 * d.b; const H = d.h + 2 * d.b; const pxmm = 9; // about 230 dpi
  const cv = document.createElement('canvas'); cv.width = Math.round(W * pxmm); cv.height = Math.round(H * pxmm);
  const g = cv.getContext('2d'); g.fillStyle = '#FFFDF0'; g.fillRect(0, 0, cv.width, cv.height);
  const r = im.naturalWidth / im.naturalHeight;
  if (st.backFit === 'cover') {
    let w = cv.width; let h = w / r; if (h < cv.height) { h = cv.height; w = h * r; }
    g.drawImage(im, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
  } else {
    const inset = (d.b + Math.max(5, Math.min(d.w, d.h) * 0.06)) * pxmm; const bw = cv.width - 2 * inset; const bh = cv.height - 2 * inset;
    let w = bw; let h = w / r; if (h > bh) { h = bh; w = h * r; }
    g.drawImage(im, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
  }
  return cv.toDataURL('image/jpeg', 0.9);
}

// The PDF: page 1 the fronts with crop marks, page 2 the backs on the same spots.
// All cards on a sheet are the same and sit symmetrically, so the backs land behind the fronts whichever way the sheet turns.
export async function makeTablePdf(card, menu, lib, st) {
  await Promise.all([loadScript('vendor/html2canvas.min.js', 'html2canvas'), loadScript('vendor/jspdf.min.js', 'jspdf')]);
  const d = cardDims(st.size, st.orient);
  const fr = document.createElement('iframe');
  fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
  fr.style.cssText = 'position:fixed;left:-12000px;top:0;width:1200px;height:900px;border:0;visibility:visible';
  document.body.appendChild(fr);
  try {
    const doc = await ready(fr, faceHtml(card, menu, lib, st));
    const fit = fitFace(doc, startSize(d));
    await mainFonts();
    const face = doc.querySelector('.tc-face');
    const scale = Math.min(3.2, 3400 / face.offsetWidth);
    const cv = await window.html2canvas(face, { scale, backgroundColor: '#FFFDF0', useCORS: true, logging: false });
    const front = cv.toDataURL('image/jpeg', 0.92);
    const back = await backImage(st, d);
    const { jsPDF } = window.jspdf;
    const [SW, SH] = d.sheet;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: d.landscape ? 'landscape' : 'portrait', compress: true });
    const cells = [];
    for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) cells.push([d.m + c * d.w, d.m + r * d.h]);
    const put = (img, alias) => cells.forEach(([x, y]) => pdf.addImage(img, 'JPEG', x - d.b, y - d.b, d.w + 2 * d.b, d.h + 2 * d.b, alias, 'FAST'));
    put(front, 'tcfront');
    if (d.cut) {
      // crop marks in the margin only, never on the card: one per cut line at each end
      pdf.setDrawColor(0); pdf.setLineWidth(0.2);
      const gap = d.b + 1.5;
      for (let c = 0; c <= d.cols; c++) { const x = d.m + c * d.w; pdf.line(x, 2, x, d.m - gap); pdf.line(x, SH - 2, x, SH - d.m + gap); }
      for (let r = 0; r <= d.rows; r++) { const y = d.m + r * d.h; pdf.line(2, y, d.m - gap, y); pdf.line(SW - 2, y, SW - d.m + gap, y); }
    }
    pdf.addPage('a4', d.landscape ? 'landscape' : 'portrait');
    put(back, 'tcback');
    const name = `Wintertuin tafelkaart ${String(card.title || card.name || 'menu').replace(/[\\/:*?"<>|]/g, '')} ${d.label} ${d.portrait ? 'staand' : 'liggend'}.pdf`;
    return { file: new File([pdf.output('blob')], name, { type: 'application/pdf' }), fit };
  } finally { fr.remove(); }
}

export function printSteps(size, orient) {
  const d = cardDims(size, orient);
  const flip = d.landscape ? 'korte zijde' : 'lange zijde';
  const steps = [
    `Print op A4, ${d.landscape ? 'liggend' : 'staand'}, dubbelzijdig, <strong>omslaan via de ${flip}</strong>.`,
    'Kies bij schaal of formaat <strong>Werkelijke grootte</strong> (100%), niet "Aanpassen aan pagina". Anders kloppen de snijtekens niet.',
  ];
  if (d.cut) {
    const mid = [d.rows > 1 ? 'één keer horizontaal' : '', d.cols > 1 ? 'één keer verticaal' : ''].filter(Boolean).join(' en ');
    steps.push(`Snijd langs de snijtekens: eerst de vier buitenranden, dan ${mid} door het midden.`);
  } else steps.push('Niet snijden: het hele vel is de kaart.');
  steps.push('Print eerst één testvel en houd het tegen het licht: staat de achterkant recht achter de voorkant?');
  return steps;
}
const sizeNote = (d) => `${Math.round(d.w)} x ${Math.round(d.h)} mm`;

// ------------------------------------------------------------------ the dialog
export function openTableCard(card, menu, lib, onSave) {
  const st = tableSettings(card);
  const mgr = isManager();
  let changed = false;
  const dlg = document.createElement('div');
  dlg.className = 'k-overlay tc-overlay';
  dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
  document.body.appendChild(dlg);
  const chip = (on, attr, label) => `<button type="button" class="chip ${on ? 'on' : ''}" ${attr}>${label}</button>`;
  const paint = () => {
    const d = cardDims(st.size, st.orient);
    dlg.innerHTML = `<div class="k-msg tc-dlg">
      <div class="dp-head"><h2>${L({ en: 'Table cards', nl: 'Tafelkaartjes printen' })}</h2><button type="button" class="dish-pencil" data-x aria-label="${L({ en: 'Close', nl: 'Sluiten' })}"><i class="ic ic-x" aria-hidden="true"></i></button></div>
      <p class="small muted">${L({ en: 'This menu on the front, a picture on the back. Printed double-sided on A4 with crop marks.', nl: 'Dit menu op de voorkant, een afbeelding op de achterkant. Dubbelzijdig op A4, met snijtekens.' })}</p>
      <div class="tc-row"><span class="tc-lbl">${L({ en: 'Size', nl: 'Formaat' })}</span><div class="chips">
        ${Object.entries(SIZES).map(([k, s]) => chip(st.size === k, `data-size="${k}"`, `${s.label} <small>${s.per} per A4</small>`)).join('')}</div></div>
      <div class="tc-row"><span class="tc-lbl">${L({ en: 'Card', nl: 'Kaartje' })}</span><div class="chips">
        ${chip(!d.portrait, 'data-orient="landscape"', L({ en: 'Landscape', nl: 'Liggend' }))}${chip(d.portrait, 'data-orient="portrait"', L({ en: 'Portrait', nl: 'Staand' }))}</div></div>
      <div class="tiny muted">${d.cut ? L({ en: `Card ${sizeNote(d)}: a little smaller than ${d.label}, the printer needs room for the crop marks.`, nl: `Kaartje van ${sizeNote(d)}: iets kleiner dan ${d.label}, de printer heeft ruimte nodig voor de snijtekens.` }) : L({ en: 'The whole sheet is the card.', nl: 'Het hele vel is de kaart.' })}</div>
      <div class="tc-prev ${d.portrait ? 'por' : ''}">
        <figure><div class="tc-box" style="aspect-ratio:${d.w + 2 * d.b}/${d.h + 2 * d.b}"><iframe id="tc-frame" title="${L({ en: 'Front', nl: 'Voorkant' })}"></iframe></div><figcaption>${L({ en: 'Front', nl: 'Voorkant' })}</figcaption></figure>
        <figure><div class="tc-box tc-back ${st.backFit}" style="aspect-ratio:${d.w + 2 * d.b}/${d.h + 2 * d.b}"><img src="${esc(backUrl(st))}" alt="" crossorigin="anonymous"></div><figcaption>${L({ en: 'Back', nl: 'Achterkant' })}</figcaption></figure>
      </div>
      <div class="small" id="tc-fit" aria-live="polite"></div>
      <div class="tc-row"><span class="tc-lbl">${L({ en: 'Decoration', nl: 'Versiering' })}</span><div class="chips">
        ${chip(st.ornament === 'none', 'data-orn="none"', L({ en: 'None', nl: 'Geen' }))}
        ${st.ornament !== 'none' ? chip(true, 'data-orn="keep"', L({ en: 'Own picture', nl: 'Eigen afbeelding' })) : ''}
        ${mgr ? `<label class="chip" for="tc-up-orn">+ ${L({ en: 'Upload', nl: 'Uploaden' })}</label><input type="file" id="tc-up-orn" accept="image/png,image/jpeg,image/webp" hidden>` : ''}</div></div>
      <div class="tc-row"><span class="tc-lbl">${L({ en: 'Back', nl: 'Achterkant' })}</span><div class="chips">
        ${chip(st.back === 'default', 'data-back="default"', L({ en: 'Greenhouse', nl: 'Kas (ansichtkaart)' }))}
        ${st.back !== 'default' ? chip(true, 'data-back="keep"', L({ en: 'Own picture', nl: 'Eigen afbeelding' })) : ''}
        ${mgr ? `<label class="chip" for="tc-up-back">+ ${L({ en: 'Upload', nl: 'Uploaden' })}</label><input type="file" id="tc-up-back" accept="image/png,image/jpeg,image/webp" hidden>` : ''}
        <span class="tc-sep"></span>${chip(st.backFit === 'contain', 'data-fit="contain"', L({ en: 'With border', nl: 'Met rand' }))}${chip(st.backFit === 'cover', 'data-fit="cover"', L({ en: 'To the edge', nl: 'Tot de rand' }))}</div></div>
      <label class="check small"><input type="checkbox" id="tc-codes" ${st.codes ? 'checked' : ''}> ${L({ en: 'Allergen numbers on the card', nl: 'Allergeennummers op de kaart' })}</label>
      <div class="tc-steps"><strong>${L({ en: 'How to print', nl: 'Zo print je' })}</strong><ol>${printSteps(st.size, st.orient).map((x) => `<li>${x}</li>`).join('')}</ol></div>
      <div class="modal-actions"><button type="button" class="btn" data-x>${L({ en: 'Close', nl: 'Sluiten' })}</button><button type="button" class="btn-primary" id="tc-pdf"><i class="ic ic-download" aria-hidden="true"></i> ${L({ en: 'Make PDF', nl: 'Pdf maken' })}</button></div></div>`;
    bindDlg(); preview();
  };
  const preview = async () => {
    const fr = dlg.querySelector('#tc-frame'); if (!fr) return;
    const d = cardDims(st.size, st.orient);
    try {
      const doc = await ready(fr, faceHtml(card, menu, lib, st));
      const fit = fitFace(doc, startSize(d));
      const face = doc.querySelector('.tc-face');
      const z = fr.clientWidth / face.offsetWidth;
      face.style.transformOrigin = 'top left'; face.style.transform = `scale(${z})`;
      const el = dlg.querySelector('#tc-fit');
      if (el) {
        el.className = `small ${fit.ok ? 'muted' : 'tc-warn'}`;
        el.textContent = !fit.ok ? L({ en: 'The menu does not fit on this size. Choose a bigger size, or hide dishes on the card.', nl: 'Het menu past niet op dit formaat. Kies een groter formaat, of verberg gerechten op de kaart.' })
          : fit.shrunk ? L({ en: `The text was made a little smaller to fit (${fit.k.toFixed(1)} pt).`, nl: `De tekst is iets kleiner gemaakt zodat alles past (${fit.k.toFixed(1)} pt).` }) : '';
      }
    } catch { /* preview only */ }
  };
  const upload = async (file) => {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `tafelkaart/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, file, { contentType: file.type || 'image/jpeg' });
    if (error) throw error;
    return sb.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
  };
  const set = (k, v) => { if (st[k] !== v) { st[k] = v; changed = true; } paint(); };
  function bindDlg() {
    dlg.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close));
    dlg.querySelectorAll('[data-size]').forEach((b) => (b.onclick = () => set('size', b.dataset.size)));
    dlg.querySelectorAll('[data-orient]').forEach((b) => (b.onclick = () => set('orient', b.dataset.orient)));
    dlg.querySelectorAll('[data-orn]').forEach((b) => (b.onclick = () => { if (b.dataset.orn !== 'keep') set('ornament', b.dataset.orn); }));
    dlg.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => { if (b.dataset.back !== 'keep') set('back', b.dataset.back); }));
    dlg.querySelectorAll('[data-fit]').forEach((b) => (b.onclick = () => set('backFit', b.dataset.fit)));
    dlg.querySelector('#tc-codes').onchange = (e) => set('codes', e.target.checked);
    [['#tc-up-orn', 'ornament'], ['#tc-up-back', 'back']].forEach(([sel, key]) => {
      const inp = dlg.querySelector(sel); if (!inp) return;
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        if (f.size > 12e6) return toastError(new Error(L({ en: 'That picture is over 12 MB', nl: 'Die afbeelding is groter dan 12 MB' })));
        toast(L({ en: 'Uploading...', nl: 'Bezig met uploaden...' }));
        try { set(key, await upload(f)); } catch (e) { toastError(e); }
      };
    });
    const go = dlg.querySelector('#tc-pdf');
    go.onclick = async () => {
      go.disabled = true; go.classList.add('busy');
      try {
        const { file, fit } = await makeTablePdf(card, menu, lib, st);
        const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        toast(fit.ok ? L({ en: 'PDF downloaded', nl: 'Pdf gedownload' }) : L({ en: 'PDF downloaded, but the menu does not fully fit', nl: 'Pdf gedownload, maar het menu past niet helemaal' }));
        if (changed && mgr && onSave) { card.table = { ...st }; changed = false; try { await onSave(); } catch (e) { toastError(e); } }
      } catch (e) { toastError(e); }
      go.disabled = false; go.classList.remove('busy');
    };
  }
  const close = () => {
    dlg.remove(); document.removeEventListener('keydown', esc_);
    if (changed && mgr && onSave) { card.table = { ...st }; changed = false; onSave().catch(toastError); }
  };
  const esc_ = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', esc_);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  paint();
}

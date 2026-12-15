/*
 * Informe de producción de un lote (PDF carta): cosechas con fechas y kilos, ventas, costos y resultado.
 * Uso:  NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt node informes/generar_informe_produccion.mjs [lote] [palabra de las ventas] [salida.pdf]
 *   lote: parte del código o del cultivo del lote (por defecto «tronus»)
 *   palabra de las ventas: texto que está en el concepto de los ingresos de ese cultivo (por defecto «tomate»)
 * Todo sale de Supabase. Los ingresos no dicen cuántos kilos cubren, así que el precio por kilo es un promedio.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const BUSCA = (process.argv[2] || 'tronus').toLowerCase(), PALABRA = process.argv[3] || 'tomate';
const hoy = new Date().toISOString().slice(0, 10);
const SUPA = 'https://sueramxzbibijuaamzbi.supabase.co', KEY = process.env.SUPABASE_KEY || 'sb_publishable_z94UVtLm_UN4rJUuGMGS4w_FwTc79Fc';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright').catch(() => import('/opt/node22/lib/node_modules/playwright/index.mjs'));

const num = v => parseFloat(v) || 0;
const plata = n => '$' + Math.round(n).toLocaleString('es-CO');
const kg = n => Math.round(n).toLocaleString('es-CO') + ' kg';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fecha = d => { const [a, m, dd] = String(d).slice(0, 10).split('-'); return `${+dd} ${MESES[+m - 1].slice(0, 3)} ${a}`; };
const fechaLarga = d => { const [a, m, dd] = String(d).slice(0, 10).split('-'); return `${+dd} de ${MESES[+m - 1]} de ${a}`; };
async function api(tabla, filtro) {
  const r = await fetch(`${SUPA}/rest/v1/${tabla}?${filtro}`, { headers: { apikey: KEY } });
  if (!r.ok) throw new Error(`${tabla}: ${r.status} ${await r.text()}`);
  return r.json();
}

/* ── datos ── */
const lotes = (await api('lotes', 'activo=neq.false&select=*')).filter(l => [l.codigo, l.cultivo, l.variedad].join(' ').toLowerCase().includes(BUSCA));
if (lotes.length !== 1) throw new Error(`Busqué «${BUSCA}» y encontré ${lotes.length} lotes: ${lotes.map(l => l.codigo).join(', ')}`);
const L = lotes[0];
const [cosechas, compras, jornales, ingresos] = await Promise.all([
  api('cosechas', `lote_id=eq.${L.id}&order=fecha_recoleccion`),
  api('compras', `lote_id=eq.${L.id}&select=*&limit=5000`),
  api('jornales', `lote_id=eq.${L.id}&order=fecha`),
  api('ingresos', `concepto=ilike.*${encodeURIComponent(PALABRA)}*&order=fecha`)
]);
const kilos = c => num(c.volumen_kg) || num(c.unidades) * num(c.peso_unidad);
const cos = cosechas.map(c => ({ fecha: String(c.fecha_recoleccion).slice(0, 10), kg: kilos(c), calidad: c.calidad || '', obs: c.observaciones || '' }));
const totalKg = cos.reduce((a, c) => a + c.kg, 0);
const ventas = ingresos.map(i => ({ fecha: String(i.fecha).slice(0, 10), concepto: i.concepto.replace(/^Venta de [^—]*—\s*/i, ''), valor: num(i.valor_total) }));
const totalVentas = ventas.reduce((a, v) => a + v.valor, 0);
const consumos = compras.filter(c => c.origen === 'consumo'), directas = compras.filter(c => c.origen !== 'consumo');
const cInsumos = consumos.reduce((a, c) => a + num(c.valor_total), 0);
const cSemilla = directas.filter(c => c.categoria === 'Semilla').reduce((a, c) => a + num(c.valor_total), 0);
const cOtras = directas.filter(c => c.categoria !== 'Semilla').reduce((a, c) => a + num(c.valor_total), 0);
const cJornales = jornales.reduce((a, j) => a + num(j.valor_total), 0);
const costo = cInsumos + cSemilla + cOtras + cJornales;
const resultado = totalVentas - costo;
const precioKg = totalKg ? totalVentas / totalKg : 0, costoKg = totalKg ? costo / totalKg : 0;
const siembra = L.fecha_siembra ? String(L.fecha_siembra).slice(0, 10) : '';
const diasPrimera = siembra && cos.length ? Math.round((Date.parse(cos[0].fecha) - Date.parse(siembra)) / 86400000) : null;
const plantas = /planta/i.test(L.siembra_unidad || '') ? num(L.siembra_cantidad) : 0;
const SALIDA = path.resolve(process.argv[4] || path.join(AQUI, 'salida', `Informe_produccion_${L.cultivo}_${L.variedad || L.codigo}_${hoy}.pdf`.replace(/\s+/g, '_')));

/* Gráfica de kilos por cosecha (SVG) */
function grafica() {
  const W = 700, H = 150, pl = 44, pb = 28, pt = 14, max = Math.max(...cos.map(c => c.kg), 1), n = cos.length, ancho = (W - pl) / n;
  const barras = cos.map((c, i) => {
    const h = (H - pb - pt) * c.kg / max, x = pl + i * ancho + ancho * 0.18, y = H - pb - h;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(ancho * 0.64).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="#639922"/>
      <text x="${(x + ancho * 0.32).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="#2A4F08" font-weight="bold">${Math.round(c.kg).toLocaleString('es-CO')}</text>
      <text x="${(x + ancho * 0.32).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="9" fill="#5a6a4a">${fecha(c.fecha).slice(0, -5)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block"><line x1="${pl}" y1="${H - pb}" x2="${W}" y2="${H - pb}" stroke="#c9d4bb"/>
    <text x="4" y="${pt + 8}" font-size="9" fill="#5a6a4a">kilos</text>${barras}</svg>`;
}

const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Producción ${esc(L.cultivo)} ${esc(L.variedad || '')}</title><style>
@page{size:Letter;margin:15mm 14mm 16mm}
body{font-family:Arial,Helvetica,sans-serif;color:#1a1f14;font-size:10.5pt;line-height:1.4;margin:0}
.cab{background:linear-gradient(135deg,#2A4F08,#4a7a14);color:#fff;border-radius:6px;padding:7mm 9mm 6mm;margin-bottom:5mm}
.cab .lugar{font-size:9pt;letter-spacing:.18em;text-transform:uppercase;opacity:.9}
.cab h1{font-family:Georgia,'Liberation Serif',serif;font-size:25pt;margin:2mm 0 1mm;line-height:1.1}
.cab .sub{font-size:11.5pt;opacity:.95}
.cifras{display:flex;gap:4mm;margin:0 0 5mm}
.cifras div{flex:1;min-width:0;box-sizing:border-box;border:1px solid #c9d4bb;border-top:4px solid #639922;border-radius:4px;padding:3mm 4mm;background:#F7FAF1}
.cifras span{display:block;font-size:8pt;color:#5a6a4a;text-transform:uppercase;letter-spacing:.06em}
.cifras b{display:block;font-size:14pt;color:#2A4F08;margin-top:1mm}
h2{font-size:12.5pt;color:#2A4F08;border-bottom:2px solid #639922;padding-bottom:3px;margin:16px 0 8px;break-after:avoid}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #c9d4bb;padding:2.6px 7px;text-align:left}tr{break-inside:avoid}th{background:#EAF3DE;font-size:9.5pt}
td.n,th.n{text-align:right;white-space:nowrap}tr.tot td{font-weight:bold;background:#EAF3DE}
.datos td{border:none;border-bottom:1px solid #e1e8d6;padding:3px 4px}.datos td:first-child{width:34%;color:#5a6a4a}
.nota{font-size:9pt;color:#444;margin:6px 0 0}.destacado{margin:10px 0;padding:9px 12px;border-left:4px solid #639922;background:#F4FAE6}
.dos{display:flex;gap:6mm}.dos>div{flex:1}
.pie{font-size:8pt;color:#777;margin-top:12px}
</style></head><body>
<div class="cab"><div class="lugar">Finca El Retiro · Pradera, Valle del Cauca</div>
  <h1>Producción de ${esc(L.cultivo)} ${esc(L.variedad || '')}</h1><div class="sub">Lote «${esc(L.codigo)}» · informe del ${fechaLarga(hoy)}</div></div>

<div class="cifras">
  <div><span>Producido</span><b>${kg(totalKg)}</b></div>
  <div><span>Vendido</span><b>${plata(totalVentas)}</b></div>
  <div><span>Precio promedio</span><b>${plata(precioKg)} / kg</b></div>
  <div><span>Resultado anotado</span><b>${plata(resultado)}</b></div>
</div>

<table class="datos"><tr><td>Cultivo</td><td>${esc(L.cultivo)} ${esc(L.variedad || '')} · ${esc(L.ambiente === 'cubierto' ? 'cubierto' : 'campo abierto')}</td></tr>
<tr><td>Siembra</td><td>${siembra ? fechaLarga(siembra) : '—'}${L.siembra_cantidad ? ` · ${Math.round(num(L.siembra_cantidad)).toLocaleString('es-CO')} ${esc(L.siembra_unidad || '')}` : ''}</td></tr>
<tr><td>Cosechas anotadas</td><td>${cos.length} · del ${cos.length ? fecha(cos[0].fecha) : '—'} al ${cos.length ? fecha(cos.at(-1).fecha) : '—'}${diasPrimera != null ? ` · la primera a los ${diasPrimera} días de sembrado` : ''}</td></tr>
${plantas ? `<tr><td>Rendimiento</td><td>${(totalKg / plantas).toFixed(1).replace('.', ',')} kg por planta</td></tr>` : ''}
<tr><td>Estado del lote</td><td>${esc(L.estado)}${L.fecha_fin ? ' el ' + fecha(L.fecha_fin) : ''}</td></tr></table>

<h2>1. Cosechas (kilos por fecha)</h2>
${cos.length ? grafica() : ''}
<table style="margin-top:6px"><tr><th>#</th><th>Fecha</th><th class="n">Kilos</th><th class="n">Acumulado</th><th>Calidad</th></tr>
${(() => { let ac = 0; return cos.map((c, i) => `<tr><td>${i + 1}</td><td>${fecha(c.fecha)}</td><td class="n">${kg(c.kg)}</td><td class="n">${kg(ac += c.kg)}</td><td>${esc(c.calidad)}</td></tr>`).join(''); })()}
<tr class="tot"><td colspan="2">Total</td><td class="n">${kg(totalKg)}</td><td></td><td></td></tr></table>

<h2>2. Ventas (plata que entró)</h2>
<table><tr><th>#</th><th>Fecha</th><th>Detalle</th><th class="n">Valor</th></tr>
${ventas.map((v, i) => `<tr><td>${i + 1}</td><td>${fecha(v.fecha)}</td><td>${esc(v.concepto)}</td><td class="n">${plata(v.valor)}</td></tr>`).join('')}
<tr class="tot"><td colspan="3">Total vendido</td><td class="n">${plata(totalVentas)}</td></tr></table>
<p class="nota">Los pagos no dicen cuántos kilos cubre cada uno, por eso el precio por kilo es un promedio: ${plata(totalVentas)} ÷ ${kg(totalKg)} = <b>${plata(precioKg)} por kilo</b>. Para el precio de cada cosecha hay que anotar la venta con sus kilos.</p>

<div class="dos"><div>
<h2>3. Costos anotados al lote</h2>
<table><tr><th>Concepto</th><th class="n">Valor</th></tr>
<tr><td>Insumos gastados (abonos y fumigaciones, ${consumos.length} aplicaciones)</td><td class="n">${plata(cInsumos)}</td></tr>
${cSemilla ? `<tr><td>Semilla</td><td class="n">${plata(cSemilla)}</td></tr>` : ''}
${cOtras ? `<tr><td>Otras compras del lote</td><td class="n">${plata(cOtras)}</td></tr>` : ''}
<tr><td>Jornales (${jornales.length})</td><td class="n">${plata(cJornales)}</td></tr>
<tr class="tot"><td>Total costos</td><td class="n">${plata(costo)}</td></tr></table></div>
<div>
<h2>4. Resultado</h2>
<table><tr><td>Vendido</td><td class="n">${plata(totalVentas)}</td></tr>
<tr><td>Costos anotados</td><td class="n">− ${plata(costo)}</td></tr>
<tr class="tot"><td>Queda</td><td class="n">${plata(resultado)}</td></tr>
<tr><td>Costo por kilo</td><td class="n">${plata(costoKg)}</td></tr>
<tr><td>Precio promedio por kilo</td><td class="n">${plata(precioKg)}</td></tr>
<tr><td>Ganancia por kilo</td><td class="n">${plata(precioKg - costoKg)}</td></tr></table></div></div>
<div class="destacado">No incluye costos que no están anotados al lote (por ejemplo estacas, transporte o la cuota del crédito) ni cosechas o ventas que no se hayan registrado en la app.</div>
<div class="pie">Valores en pesos colombianos. Datos de la app de la finca al ${fechaLarga(hoy)}.</div>
</body></html>`;

const navegador = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const pag = await navegador.newPage();
await pag.setContent(html, { waitUntil: 'load' });
fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
await pag.pdf({ path: SALIDA, format: 'Letter', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
  footerTemplate: `<div style="font-size:7pt;color:#888;width:100%;text-align:center;font-family:Arial">Producción ${esc(L.cultivo)} ${esc(L.variedad || '')} · Finca El Retiro · página <span class="pageNumber"></span> de <span class="totalPages"></span></div>` });
await navegador.close();
console.log(`Informe listo: ${SALIDA}\n${cos.length} cosechas · ${kg(totalKg)} · ventas ${plata(totalVentas)} · costos ${plata(costo)} · resultado ${plata(resultado)}`);

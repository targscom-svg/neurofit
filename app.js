import { FilesetResolver, PoseLandmarker } from './vendor/vision_bundle.mjs';
import { EXERCICIOS, MUSC, SEG, analisa, anguloAoVivo, contaAoVivo, calorias } from './analise.js';
import { limpa, detectaVista, filtroVivo } from './pontos.js';
import { corpoSVG, criaAnimacao, repDoUsuario } from './corpo.js';

{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ic = (n, cls = 'ic') => `<svg class="${cls}"><use href="#i-${n}"/></svg>`;
const virg = x => String(x).replace('.', ',');
const FPS = 12, MAXSEG = 90;
let ex = 'flexao', R = null, sample = null, anim = null;
let slots = { lateral: null, frontal: null };
let W = 0, H = 0; // tamanho do vídeo em uso
let cancelado = false;

// ---------- perfil (fica só neste celular)
const PK = 'neurofit-perfil';
let perfil = { prec: 'max' };
try { perfil = { ...perfil, ...JSON.parse(localStorage.getItem(PK) || '{}') }; } catch (e) { }
const salvaPerfil = () => { try { localStorage.setItem(PK, JSON.stringify(perfil)); } catch (e) { } };

// ---------- desenhos
const FIG = {
  flexao: '<line class="chao" x1="4" y1="46" x2="74" y2="46"/><g class="fig"><circle class="hd" cx="12" cy="24" r="5"/><path d="M19 28 L68 42 M20 29 L22 45"/></g>',
  agachamento: '<line class="chao" x1="4" y1="49" x2="74" y2="49"/><g class="fig"><circle class="hd" cx="42" cy="8" r="5"/><path d="M40 15 L32 31 L49 33 L43 47 M39 19 L58 23"/></g>',
  abdominal: '<line class="chao" x1="4" y1="46" x2="74" y2="46"/><g class="fig"><circle class="hd" cx="16" cy="24" r="5"/><path d="M22 29 L42 43 L54 28 L66 44 M22 29 L32 26"/></g>',
  rosca: '<line class="chao" x1="4" y1="50" x2="74" y2="50"/><g class="fig"><circle class="hd" cx="36" cy="7" r="5"/><path d="M36 14 L36 32 L33 48 M36 32 L40 48 M36 17 L38 29 L49 20"/><path d="M46 15 L53 24" stroke-width="7"/></g>'
};
const CENA = {
  'flexao-lateral': '<svg viewBox="0 0 160 120"><line x1="10" y1="96" x2="150" y2="96" stroke="#334155" stroke-width="3"/><g class="fig"><circle class="hd" cx="122" cy="58" r="8"/><path d="M112 64 L24 88 M110 65 L112 94"/></g></svg>',
  'flexao-frontal': '<svg viewBox="0 0 160 120"><g class="fig"><path d="M74 40 L76 20 M86 40 L84 20 M64 74 L74 40 L86 40 L96 74 Z M64 74 L48 84 L54 104 M96 74 L112 84 L106 104"/><circle class="hd" cx="80" cy="92" r="10"/></g></svg>',
  'agachamento-lateral': '<svg viewBox="0 0 160 120"><line x1="30" y1="110" x2="130" y2="110" stroke="#334155" stroke-width="3"/><g class="fig"><circle class="hd" cx="82" cy="20" r="8"/><path d="M80 30 L64 64 L94 68 L84 108 M78 36 L110 44"/></g></svg>',
  'agachamento-frontal': '<svg viewBox="0 0 160 120"><g class="fig"><circle class="hd" cx="80" cy="16" r="8"/><path d="M66 30 L94 30 L90 62 L70 62 Z M70 62 L58 82 L66 108 M90 62 L102 82 L94 108 M66 30 L72 50 M94 30 L88 50"/></g></svg>',
  'abdominal-lateral': '<svg viewBox="0 0 160 120"><line x1="10" y1="96" x2="150" y2="96" stroke="#334155" stroke-width="3"/><g class="fig"><circle class="hd" cx="36" cy="62" r="8"/><path d="M44 68 L80 92 L104 64 L128 94 M46 70 L62 64"/></g></svg>',
  'abdominal-frontal': '<svg viewBox="0 0 160 120"><g class="fig"><circle class="hd" cx="80" cy="22" r="9"/><path d="M60 36 L100 36 L94 70 L66 70 Z M66 70 L52 96 L66 108 M94 70 L108 96 L94 108 M60 36 L72 54 M100 36 L88 54"/></g></svg>',
  'rosca-lateral': '<svg viewBox="0 0 160 120"><line x1="30" y1="112" x2="130" y2="112" stroke="#334155" stroke-width="3"/><g class="fig"><circle class="hd" cx="80" cy="16" r="8"/><path d="M80 26 L80 64 L76 110 M80 64 L86 110 M80 30 L82 54 L102 40"/><path d="M98 33 L106 46" stroke-width="8"/></g></svg>',
  'rosca-frontal': '<svg viewBox="0 0 160 120"><g class="fig"><circle class="hd" cx="80" cy="14" r="8"/><path d="M66 28 L94 28 L90 64 L70 64 Z M70 64 L66 110 M90 64 L94 110 M66 28 L62 54 L64 34 M94 28 L98 54 L96 34"/><path d="M56 32 L72 32 M88 32 L104 32" stroke-width="6"/></g></svg>'
};
const tile = k => `<svg viewBox="0 0 78 54" aria-hidden="true">${FIG[k]}</svg>`;

// ---------- telas e navegação
const PRINCIPAIS = ['inicio', 'hist', 'perfil'];
function tela(id) {
  if (id !== 'res') paraAnim();
  document.querySelectorAll('.tela').forEach(t => t.classList.toggle('on', t.id === 't-' + id));
  $('nav').hidden = !PRINCIPAIS.includes(id);
  for (const b of $('nav').querySelectorAll('[data-ir]')) { if (b.dataset.ir === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  if (id === 'inicio') mostraInicio();
  if (id === 'hist') mostraHist();
  if (id === 'perfil') mostraPerfil();
  scrollTo(0, 0);
}
document.addEventListener('click', e => {
  const ir = e.target.closest('[data-ir]');
  if (ir) { pararVideo(); if (stream) fechaCamera(); tela(ir.dataset.ir); }
  if (e.target.closest('#home')) { pararVideo(); if (stream) fechaCamera(); tela('inicio'); }
  if (e.target.closest('#b-perfil')) { pararVideo(); tela('perfil'); }
});
let toastT = 0;
function toast(msg) { const t = $('toast'); t.innerHTML = ic('ok') + `<span>${esc(msg)}</span>`; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 4200); }

$('exs').innerHTML = Object.entries(EXERCICIOS).map(([k, e]) => `<button class="ex" data-ex="${k}"><span class="tile">${tile(k)}</span><span><b>${e.nome}</b><span class="m">${e.alvo.map(m => MUSC[m]).join(' e ')}</span></span></button>`).join('');
$('hero-corpo').innerHTML = corpoSVG([{ id: 'peito', pct: 40, alvo: true, estado: 'alvo' }, { id: 'abdomen', pct: 30, alvo: true, estado: 'alvo' }, { id: 'quadriceps', pct: 35, alvo: true, estado: 'alvo' }, { id: 'biceps', pct: 30, alvo: true, estado: 'alvo' }, { id: 'gluteos', pct: 30, alvo: true, estado: 'alvo' }, { id: 'ombro', pct: 30, estado: 'demais' }]);
$('exs').addEventListener('click', e => {
  const b = e.target.closest('[data-ex]'); if (!b) return;
  if (b.dataset.ex !== ex) slots = { lateral: null, frontal: null };
  ex = b.dataset.ex; mostraGravar();
});

function mostraInicio() {
  const n = (perfil.nome || '').trim().split(/\s+/)[0];
  $('saud').textContent = n ? `Bom treino, ${n}!` : 'Bom treino!';
  $('av-letra').innerHTML = n ? esc(n[0].toUpperCase()) : ic('user');
  const h = lerHist();
  $('ultimo').hidden = !h.length;
  $('ult-l').innerHTML = h.length ? linhaHist(h[0], 0, h) : '';
}

function mostraGravar() {
  const E = EXERCICIOS[ex];
  $('g-tit').textContent = E.nome;
  $('g-tile').innerHTML = tile(ex);
  $('g-musc').textContent = 'Trabalha: ' + E.alvo.map(m => MUSC[m].toLowerCase()).join(' e ');
  $('slots').innerHTML = Object.entries(E.vistas).map(([v, V]) => {
    const s = slots[v];
    return `<div class="slot ${s ? 'cheio' : ''}" data-v="${v}">
      <div class="prev" data-arrasta="${s ? v : ''}">${s?.thumb ? `<img src="${s.thumb}" alt="Prévia do vídeo ${V.nome.toLowerCase()}"><span class="arraste">Segure e arraste</span>` : CENA[ex + '-' + v]}</div>
      <div><div class="cab"><b>${V.nome}</b>${s ? `<span class="tag ok">✓ ${s.reps} rep${s.reps === 1 ? '' : 's'}</span>` : v === 'lateral' ? '<span class="tag">Mais importante</span>' : ''}</div>
      <p>${s ? `Vê: ${esc(V.ve)}.` : esc(V.dica)}</p></div>
      <div class="bts"><button class="cam" data-cam="${v}">${ic('cam')}${s ? 'Gravar de novo' : 'Gravar'}</button><label class="btn">${ic('gal')}Galeria<input type="file" accept="video/*" data-gal="${v}"></label></div>
    </div>`;
  }).join('');
  const n = Object.values(slots).filter(Boolean).length;
  $('trocar').hidden = !n;
  $('b-analisar').disabled = !n;
  $('b-analisar-txt').textContent = !n ? 'Adicione pelo menos um vídeo' : n === 1 ? 'Com o outro ângulo a análise fica mais completa' : 'Tudo pronto';
  tela('gravar');
  if (perfil.prec !== 'rap') setTimeout(() => carregaModelo('heavy').catch(() => { }), 1500); // já vai baixando
}
$('slots').addEventListener('click', e => { const b = e.target.closest('[data-cam]'); if (b) abreCamera(b.dataset.cam); });
$('slots').addEventListener('change', e => { const i = e.target.closest('[data-gal]'); if (!i) return; const f = i.files[0]; i.value = ''; if (f) processaArquivo(f, i.dataset.gal); });
$('f-cam').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) processaArquivo(f, vistaCam); });
$('b-analisar').addEventListener('click', () => {
  R = analisa(ex, { lateral: slots.lateral?.F, frontal: slots.frontal?.F });
  mostraResultado();
});

// trocar vídeos de lugar (botão ou segurar e arrastar)
function trocaSlots() {
  const a = slots.lateral, b = slots.frontal;
  slots = { lateral: b, frontal: a };
  for (const v of ['lateral', 'frontal']) if (slots[v]) slots[v].reps = contaAoVivo(ex, v, slots[v].F);
  mostraGravar();
}
$('b-trocar').addEventListener('click', trocaSlots);
{
  let timer = 0, arrastando = null, fant = null;
  const sobre = (x, y) => document.elementFromPoint(x, y)?.closest('.slot');
  $('slots').addEventListener('pointerdown', e => {
    const p = e.target.closest('[data-arrasta]'); if (!p || !p.dataset.arrasta) return;
    const de = p.dataset.arrasta, x0 = e.clientX, y0 = e.clientY;
    timer = setTimeout(() => {
      arrastando = de;
      fant = document.createElement('div'); fant.className = 'fantasma';
      fant.innerHTML = `<img src="${slots[de].thumb}" alt="">`;
      fant.style.left = x0 + 'px'; fant.style.top = y0 + 'px';
      document.body.append(fant);
      navigator.vibrate?.(30);
    }, 280);
    p.setPointerCapture?.(e.pointerId);
  });
  addEventListener('pointermove', e => {
    if (!arrastando) return;
    fant.style.left = e.clientX + 'px'; fant.style.top = e.clientY + 'px';
    document.querySelectorAll('.slot').forEach(s => s.classList.toggle('alvo-drop', s === sobre(e.clientX, e.clientY) && s.dataset.v !== arrastando));
  });
  const fim = e => {
    clearTimeout(timer);
    if (!arrastando) return;
    const alvo = sobre(e.clientX, e.clientY);
    fant?.remove(); fant = null;
    document.querySelectorAll('.slot').forEach(s => s.classList.remove('alvo-drop'));
    const de = arrastando; arrastando = null;
    if (alvo && alvo.dataset.v !== de) trocaSlots();
  };
  addEventListener('pointerup', fim); addEventListener('pointercancel', fim);
}

// ---------- modelos de pose
// "full": rápido, usado ao vivo na câmera. "heavy": o mais preciso, usado para ler os vídeos.
const modelos = {}, relogio = {};
function setSt(c, txt) {
  $('st-modelo').querySelector('.dot').className = 'dot ' + c;
  $('st-mini').className = 'dot ' + c;
  $('st-modelo').lastElementChild.textContent = txt;
  $('st-mini').title = txt;
}
// baixa um arquivo e guarda no celular para as próximas vezes
async function baixa(nome) {
  const url = new URL('./vendor/' + nome, import.meta.url).href;
  let r = null, cache = null;
  try { cache = await caches.open('neurofit-modelos-1'); r = await cache.match(url); } catch (e) { }
  if (!r) {
    r = await fetch(url);
    if (!r.ok) throw new Error('não consegui baixar a IA (' + r.status + ')');
    try { await cache?.put(url, r.clone()); } catch (e) { }
  }
  return r;
}
async function bytesModelo(tipo) {
  if (tipo === 'heavy') {
    // o modelo mais preciso vem em 2 partes (hospedagens com limite de 25 MB por arquivo)
    const partes = await Promise.all(['pose-heavy-1.bin', 'pose-heavy-2.bin'].map(async n => new Uint8Array(await (await baixa(n)).arrayBuffer())));
    const buf = new Uint8Array(partes[0].length + partes[1].length);
    buf.set(partes[0]); buf.set(partes[1], partes[0].length);
    return buf;
  }
  const r = await baixa('pose-modelo.txt');
  const bin = atob((await r.text()).trim()), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf;
}
let wasm = null;
function carregaModelo(tipo = 'full') {
  if (modelos[tipo]) return modelos[tipo];
  const p = (async () => {
    wasm ??= FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
    const files = await wasm, buf = await bytesModelo(tipo);
    let erro;
    for (const delegate of ['GPU', 'CPU']) {
      try {
        return await PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetBuffer: buf, delegate },
          runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5
        });
      } catch (e) { erro = e; }
    }
    throw erro;
  })();
  modelos[tipo] = p;
  p.catch(() => { delete modelos[tipo]; });
  if (tipo === 'full') p.then(() => setSt('ok', 'IA de visão pronta'), e => setSt('err', 'Não consegui carregar a IA de visão: ' + (e?.message || e)));
  return p;
}
carregaModelo('full');
// para ler vídeos: o modelo mais preciso, se escolhido e disponível
async function modeloVideo(txt) {
  if (perfil.prec !== 'rap') {
    try { if (!modelos.heavy) txt?.('Baixando a leitura de precisão máxima (só na primeira vez)…'); return { m: await carregaModelo('heavy'), tipo: 'heavy' }; }
    catch (e) { console.warn('precisão máxima indisponível', e); }
  }
  return { m: await carregaModelo('full'), tipo: 'full' };
}
// o MediaPipe exige tempo sempre crescente em cada modelo
const marcaTempo = (tipo, ms) => (relogio[tipo] = Math.max((relogio[tipo] || 0) + 1, Math.round(ms)));

// ---------- utilidades de vídeo
const espera = (el, ev, ms = 4000) => new Promise(r => { const t = setTimeout(r, ms); el.addEventListener(ev, () => { clearTimeout(t); r(); }, { once: true }); });
async function busca(v, t) { if (Math.abs(v.currentTime - t) < 1e-4) return; const p = espera(v, 'seeked'); v.currentTime = t; await p; }
async function preparaVideo(v) {
  if (v.readyState < 2) await espera(v, 'loadeddata', 10000);
  if (!Number.isFinite(v.duration)) { const p = espera(v, 'durationchange', 3000); v.currentTime = 1e7; await p; await busca(v, 0); }
  try { await v.play(); v.pause(); } catch (e) { }
}
// pontos fora da imagem contam como "não vistos"
const quadro = (t, r) => {
  const lm = r.landmarks?.[0], wl = r.worldLandmarks?.[0];
  if (!lm || !wl) return { t };
  return { t, p: lm.map(q => [q.x * W, q.y * H, (q.x < -.02 || q.x > 1.02 || q.y < -.02 || q.y > 1.02) ? Math.min(q.visibility ?? 1, .2) : (q.visibility ?? 1)]), w: wl.map(q => [q.x, q.y, q.z]) };
};

// Desenha o esqueleto. ox/oy: recorte; foco: apaga o que não é erro.
function desenha(ctx, f, sx, sy, verm = new Set(), lw = 4, ox = 0, oy = 0, foco = false) {
  if (!f?.p) return;
  ctx.lineCap = 'round';
  const P = i => [(f.p[i][0] - ox) * sx, (f.p[i][1] - oy) * sy];
  for (const [a, b] of SEG) {
    if (f.p[a][2] < .3 || f.p[b][2] < .3) continue;
    const ruim = foco ? verm.has(a) && verm.has(b) : verm.has(a) || verm.has(b);
    const [x1, y1] = P(a), [x2, y2] = P(b), l = ruim && foco ? lw * 1.5 : lw;
    ctx.globalAlpha = foco && !ruim ? .55 : 1;
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = l + 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = ruim ? '#ef4444' : '#22d3a0'; ctx.lineWidth = l; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (let i = 11; i < 33; i++) {
    if (f.p[i][2] < .3 || (i > 16 && i < 23)) continue;
    const [x, y] = P(i);
    ctx.fillStyle = verm.has(i) ? '#ef4444' : '#1463ff';
    ctx.beginPath(); ctx.arc(x, y, lw * 1.1, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, lw * .45, 0, 7); ctx.fill();
  }
}
// Recorta a imagem em volta do corpo (e desenha o esqueleto por cima).
async function recorte(v, f, Wv, Hv, larg, alt, verm, foco) {
  const vis = f.p.filter((q, i) => (i >= 11 || i === 0) && q[2] > .3);
  if (!vis.length) return null;
  let x0 = Math.min(...vis.map(q => q[0])), x1 = Math.max(...vis.map(q => q[0])), y0 = Math.min(...vis.map(q => q[1])), y1 = Math.max(...vis.map(q => q[1]));
  const pad = Math.max(x1 - x0, y1 - y0) * .14; x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  let w = x1 - x0, h = y1 - y0; const asp = larg / alt;
  if (w / h < asp) { const nw = h * asp; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / asp; y0 -= (nh - h) / 2; h = nh; }
  if (w > Wv) { w = Wv; h = w / asp; } if (h > Hv) { h = Hv; w = h * asp; }
  x0 = Math.max(0, Math.min(Wv - w, x0)); y0 = Math.max(0, Math.min(Hv - h, y0));
  const c = document.createElement('canvas'); c.width = larg; c.height = alt;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a1020'; ctx.fillRect(0, 0, larg, alt);
  ctx.drawImage(v, x0 * v.videoWidth / Wv, y0 * v.videoHeight / Hv, w * v.videoWidth / Wv, h * v.videoHeight / Hv, 0, 0, larg, alt);
  desenha(ctx, f, larg / w, alt / h, verm, Math.max(3, larg / 150), x0, y0, foco);
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .82));
  return b ? URL.createObjectURL(b) : null;
}
async function miniatura(F, url, Wv, Hv) {
  const com = F.filter(f => f.p), meio = com[Math.floor(com.length / 2)];
  if (!meio || !url) return null;
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = url;
  await preparaVideo(v); await busca(v, meio.t);
  return recorte(v, meio, Wv, Hv, 320, 240, new Set(), false);
}
async function guardaSlot(vista, Fbruto, url) {
  const F = limpa(Fbruto);
  // o vídeo está no lugar certo? (de lado x de frente)
  let destino = vista;
  const det = detectaVista(F);
  if (det && det !== vista && EXERCICIOS[ex].vistas[det]) {
    destino = det;
    const outro = slots[det];
    slots[det] = null;
    if (outro) { slots[vista] = outro; outro.reps = contaAoVivo(ex, vista, outro.F); }
    setTimeout(() => toast(`Esse vídeo é ${det === 'frontal' ? 'de frente' : 'de lado'}: coloquei no lugar certo.`), 300);
  }
  if (slots[destino]?.url && slots[destino].url !== url) URL.revokeObjectURL(slots[destino].url);
  slots[destino] = { F, url, W, H, reps: contaAoVivo(ex, destino, F), thumb: await miniatura(F, url, W, H) };
  mostraGravar();
}

// ---------- ler um vídeo (galeria ou gravação)
async function processaArquivo(file, vista, reserva = null) {
  cancelado = false;
  tela('proc');
  $('p-tit').textContent = 'Lendo seu corpo: ' + EXERCICIOS[ex].vistas[vista].nome.toLowerCase();
  $('p-bar').style.width = '0%';
  if (!$('p-st').querySelector('.spin')) $('p-st').prepend(Object.assign(document.createElement('span'), { className: 'spin' }));
  const txt = t => $('p-txt').textContent = t;
  const url = URL.createObjectURL(file);
  try {
    txt('Carregando a IA de visão…');
    const { m, tipo } = await modeloVideo(txt);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    txt('Abrindo o vídeo…');
    await preparaVideo(v);
    if (!v.videoWidth) throw new Error('Não consegui abrir este vídeo. Tente gravar de novo ou escolher outro arquivo.');
    W = v.videoWidth; H = v.videoHeight;
    const n = Math.max(1, Math.floor(Math.min(v.duration || 0, MAXSEG) * FPS));
    const cv = $('p-cv'), sc = Math.min(1, 720 / Math.max(W, H));
    cv.width = Math.round(W * sc); cv.height = Math.round(H * sc);
    $('p-palco').style.aspectRatio = W + ' / ' + H; $('p-palco').style.maxWidth = `min(100%, calc(55vh * ${W / H}))`;
    const ctx = cv.getContext('2d');
    const F = [], base = marcaTempo(tipo, 0) + 2000, ti = performance.now();
    for (let i = 0; i < n; i++) {
      if (cancelado) { URL.revokeObjectURL(url); return; }
      const t = i / FPS + .001;
      await busca(v, t);
      F.push(quadro(t, m.detectForVideo(v, marcaTempo(tipo, base + t * 1000))));
      if (i % 3 === 0) {
        ctx.drawImage(v, 0, 0, cv.width, cv.height); desenha(ctx, F[i], sc, sc);
        const pc = Math.round((i + 1) / n * 100), resta = (performance.now() - ti) / (i + 1) * (n - i - 1) / 1000;
        $('p-bar').style.width = pc + '%';
        txt(`Marcando os pontos do corpo${tipo === 'heavy' ? ' (precisão máxima)' : ''}: ${pc}%${i > 6 && resta > 3 ? ` · falta ~${Math.ceil(resta)} s` : ''}`);
        await new Promise(r => setTimeout(r, 0));
      }
    }
    if (F.filter(f => f.p).length < F.length * .3) throw new Error('Não encontrei seu corpo na maior parte do vídeo. Confira a luz, a distância e se o corpo inteiro aparece.');
    await guardaSlot(vista, F, url);
  } catch (e) {
    if (reserva) { await guardaSlot(vista, reserva, url); return; } // usa a leitura feita ao vivo
    txt(e?.message || String(e));
    $('p-st').querySelector('.spin')?.remove();
  }
}
$('p-cancel').addEventListener('click', () => { cancelado = true; mostraGravar(); });

// ---------- câmera em tela cheia
let stream = null, frente = false, gravando = false, rec = null, pedacos = [], t0 = 0, vivoRaf = 0, contagem = null, nF = 0, vistaCam = 'lateral', FC = [], emPeOk = false, zoomMin = null, filtro = null, modeloVivo = null;
const PARTES = [['cabeça', [0]], ['ombros', [11, 12]], ['mãos', [15, 16]], ['quadril', [23, 24]], ['joelhos', [25, 26]], ['pés', [27, 28]]];
const DEITADO = { 'flexao-lateral': 1, 'abdominal-lateral': 1 };
function faltando(r) {
  const lm = r.landmarks?.[0];
  if (!lm) return ['corpo'];
  const ve = i => lm[i].visibility > .5 && lm[i].x > .01 && lm[i].x < .99 && lm[i].y > .01 && lm[i].y < .99;
  return PARTES.filter(([, ids]) => !ids.some(ve)).map(([n]) => n);
}
function camErro(msg) { $('cam-erro').hidden = false; $('cam-erro-txt').textContent = msg; mostraGravar(); }
function aviso(txt, ok) { const a = $('c-aviso'); a.textContent = txt; a.classList.toggle('ok', !!ok); }
// o canvas fica exatamente em cima da área visível do vídeo (object-fit: contain)
function ajustaCanvas() {
  const cv = $('c-cv'), vw = innerWidth, vh = innerHeight;
  if (!W || !H) return;
  const k = Math.min(vw / W, vh / H), w = W * k, h = H * k;
  Object.assign(cv.style, { width: w + 'px', height: h + 'px', left: (vw - w) / 2 + 'px', top: (vh - h) / 2 + 'px' });
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
}
function confereGiro() {
  const precisa = DEITADO[ex + '-' + vistaCam] && innerHeight > innerWidth && !emPeOk && !gravando;
  $('c-girar').hidden = !precisa;
  ajustaCanvas();
}
addEventListener('resize', () => { if (stream) confereGiro(); });
$('c-girar-ok').addEventListener('click', () => { emPeOk = true; confereGiro(); });

async function abreCamera(vista) {
  vistaCam = vista; emPeOk = false;
  $('cam-erro').hidden = true;
  if (!navigator.mediaDevices?.getUserMedia) return camErro('Este navegador não deixa o app usar a câmera. Grave com o app de câmera do celular.');
  tela('cam');
  const E = EXERCICIOS[ex];
  $('c-tit').textContent = E.nome + ' · ' + E.vistas[vista].nome.toLowerCase();
  $('c-nome').textContent = E.angulo;
  $('c-reps').textContent = '0'; $('c-ang').textContent = '–';
  $('c-guia').innerHTML = CENA[ex + '-' + vista];
  $('c-gravar').disabled = true; $('c-gravar').classList.remove('gravando');
  aviso('Abrindo a câmera…');
  confereGiro();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: frente ? 'user' : 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
  } catch (e) {
    return camErro(e?.name === 'NotAllowedError' ? 'Você não permitiu a câmera. Libere a câmera para este site nas configurações do navegador, ou grave com o app de câmera.' : 'Não consegui abrir a câmera aqui. Grave com o app de câmera do celular.');
  }
  // grande-angular (0,5x) quando o celular permite
  const trilha = stream.getVideoTracks()[0], caps = trilha.getCapabilities?.() || {};
  zoomMin = caps.zoom && caps.zoom.min < 1 ? caps.zoom.min : null;
  $('c-zoom').hidden = !zoomMin;
  if (zoomMin) { try { await trilha.applyConstraints({ advanced: [{ zoom: zoomMin }] }); $('c-zoom').textContent = '1x'; } catch (e) { } }
  const v = $('c-vid');
  v.srcObject = stream;
  try { await v.play(); } catch (e) { }
  if (!v.videoWidth) await espera(v, 'loadeddata', 5000);
  W = v.videoWidth; H = v.videoHeight;
  $('t-cam').classList.toggle('espelho', frente);
  ajustaCanvas();
  aviso('Carregando a IA de visão…');
  try { modeloVivo = await carregaModelo('full'); } catch (e) { return camErro('Não consegui carregar a IA de visão: ' + (e?.message || e)); }
  $('c-gravar').disabled = false;
  filtro = filtroVivo();
  cancelAnimationFrame(vivoRaf); vivo();
}
$('c-zoom').addEventListener('click', async () => {
  const t = stream?.getVideoTracks()[0]; if (!t || !zoomMin) return;
  const largo = $('c-zoom').textContent === '0,5x';
  try { await t.applyConstraints({ advanced: [{ zoom: largo ? zoomMin : 1 }] }); $('c-zoom').textContent = largo ? '1x' : '0,5x'; } catch (e) { }
});
function vivo() {
  const v = $('c-vid'), cv = $('c-cv'), ctx = cv.getContext('2d');
  if (!stream) return;
  if (v.readyState >= 2) {
    if (v.videoWidth !== W || v.videoHeight !== H) { W = v.videoWidth; H = v.videoHeight; ajustaCanvas(); }
    const agora = performance.now();
    let r = null;
    try { r = modeloVivo.detectForVideo(v, marcaTempo('full', agora)); } catch (e) { }
    if (r) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      const f = quadro(0, r);
      desenha(ctx, filtro(f, agora / 1000), 1, 1, new Set(), Math.max(4, Math.max(W, H) / 220));
      const falta = faltando(r);
      $('c-guia').hidden = !!r.landmarks?.length;
      aviso(!r.landmarks?.length ? 'Fique dentro do contorno' : falta.length ? 'Fora da imagem: ' + falta.join(', ') : gravando ? 'Gravando · corpo inteiro visível' : 'Corpo inteiro visível · pode gravar', r.landmarks?.length && !falta.length);
      if (gravando) {
        f.t = (agora - t0) / 1000; FC.push(f);
        $('c-tempo').textContent = Math.floor(f.t / 60) + ':' + String(Math.floor(f.t % 60)).padStart(2, '0');
        if (++nF % 12 === 0 && FC.length > 10) { try { $('c-reps').textContent = contaAoVivo(ex, vistaCam, FC); } catch (e) { } }
        if (f.t > MAXSEG) paraGravacao();
      }
      if (f.p) { try { const x = anguloAoVivo(ex, vistaCam, f); $('c-ang').textContent = Number.isFinite(x) ? Math.round(x) + '°' : '–'; } catch (e) { } }
    }
  }
  vivoRaf = requestAnimationFrame(vivo);
}
function fechaCamera() {
  cancelAnimationFrame(vivoRaf); clearInterval(contagem);
  gravando = false; $('c-conta').hidden = true; $('c-rec').hidden = true;
  if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); }
  stream?.getTracks().forEach(t => t.stop()); stream = null;
}
function comecaGravacao() {
  $('c-gravar').disabled = true; $('c-girar').hidden = true;
  let n = 5; const c = $('c-conta'); c.hidden = false; c.textContent = n;
  contagem = setInterval(() => {
    if (--n > 0) { c.textContent = n; return; }
    clearInterval(contagem); c.hidden = true;
    FC = []; nF = 0; pedacos = [];
    const tipos = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mime = window.MediaRecorder ? tipos.find(t => MediaRecorder.isTypeSupported?.(t)) : null;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 4000000 } : undefined);
      rec.ondataavailable = e => { if (e.data.size) pedacos.push(e.data); };
      rec.start(500);
    } catch (e) { rec = null; }
    t0 = performance.now(); gravando = true;
    $('c-rec').hidden = false; $('c-gravar').disabled = false; $('c-gravar').classList.add('gravando');
  }, 1000);
}
async function paraGravacao() {
  if (!gravando) return;
  gravando = false; $('c-gravar').classList.remove('gravando'); $('c-rec').hidden = true;
  const tipo = rec?.mimeType || 'video/webm';
  if (rec && rec.state !== 'inactive') await new Promise(r => { rec.onstop = r; rec.stop(); });
  fechaCamera();
  if (FC.filter(f => f.p).length < 10) { camErro('Quase não vi seu corpo na gravação. Confira a distância e a luz e tente de novo.'); return; }
  const blob = pedacos.length ? new Blob(pedacos, { type: tipo }) : null;
  // relê o vídeo gravado com a IA mais precisa; se não der, usa a leitura ao vivo
  if (blob && perfil.prec !== 'rap') return processaArquivo(blob, vistaCam, FC);
  tela('proc'); $('p-tit').textContent = 'Guardando o vídeo…'; $('p-txt').textContent = 'Quase pronto…'; $('p-bar').style.width = '100%';
  await guardaSlot(vistaCam, FC, blob ? URL.createObjectURL(blob) : null);
}
$('c-gravar').addEventListener('click', () => gravando ? paraGravacao() : comecaGravacao());
$('c-voltar').addEventListener('click', () => { fechaCamera(); mostraGravar(); });
$('c-trocar').addEventListener('click', () => { if (gravando) return; fechaCamera(); frente = !frente; abreCamera(vistaCam); });

// ---------- resultado
let raf = 0, vistaVideo = 'lateral', animCfg = null;
function pararVideo() { cancelAnimationFrame(raf); const v = $('r-vid'); if (!v.paused) v.pause(); }
function paraAnim() { if (anim) { anim.para(); anim = null; } }
const SEV = { erro: 'Risco de lesão', atencao: 'Importante', leve: 'Ajuste fino' };
const lista = ns => ns.length > 1 ? ns.slice(0, -1).join(', ') + ' e ' + ns[ns.length - 1] : ns[0] || '';

function abreAba(a) {
  for (const b of document.querySelectorAll('.abas button')) b.setAttribute('aria-selected', b.dataset.aba === a);
  for (const p of document.querySelectorAll('.painel')) p.classList.toggle('on', p.id === 'p-' + a);
  if (a === 'mov') iniciaAnim(); else paraAnim();
  if (a !== 'vid') pararVideo();
  if (a === 'vid') mostraVideo(vistaVideo);
}
document.querySelector('.abas').addEventListener('click', e => { const b = e.target.closest('[data-aba]'); if (b) abreAba(b.dataset.aba); });
$('d-seg').addEventListener('click', e => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  for (const x of $('d-seg').children) x.setAttribute('aria-pressed', x === b);
  $('d-err').hidden = b.dataset.d !== 'err'; $('d-ok').hidden = b.dataset.d !== 'ok';
});
const irVideo = (v, t) => { vistaVideo = v; abreAba('vid'); mostraVideo(v, t); document.querySelector('.abas').scrollIntoView({ behavior: 'smooth' }); };

function mostraResultado() {
  const E = EXERCICIOS[ex];
  const ruins = R.checks.filter(c => !['ok', 'info'].includes(c.status)), bons = R.checks.filter(c => c.status === 'ok');
  const nota = R.nota, temErro = ruins.some(c => c.status === 'erro');
  $('r-nota').innerHTML = nota == null ? '–' : `${virg(nota)}<small>de 10</small>`;
  $('r-arco').style.strokeDashoffset = 264 * (1 - (nota || 0) / 10);
  $('r-veredito').textContent = nota == null ? 'Não deu para ler' : temErro ? 'Risco de lesão' : nota >= 8.5 ? 'Execução boa' : 'Precisa ajustar';
  $('r-veredito').style.color = nota == null ? '#fff' : temErro ? '#fca5a5' : nota >= 8.5 ? '#6ee7b7' : '#fcd34d';
  $('r-sub').textContent = nota == null ? 'Grave de novo seguindo o contorno na câmera.' : !ruins.length ? 'Nada para arrumar. Continue assim!' : `${ruins.length} coisa${ruins.length > 1 ? 's' : ''} para arrumar · ${bons.length} certa${bons.length === 1 ? '' : 's'}`;
  const kcal = calorias(ex, R.duracao, +perfil.peso);
  R.kcal = kcal;
  $('r-chips').innerHTML = `<span class="chip">${E.nome}</span><span class="chip">${R.nReps} rep${R.nReps === 1 ? '' : 's'}</span>` + (kcal ? `<span class="chip">≈ ${virg(kcal < 10 ? kcal.toFixed(1) : Math.round(kcal))} kcal</span>` : '') + Object.entries(E.vistas).map(([v, V]) => R.vistas.includes(v) ? `<span class="chip">${V.nome} ✓</span>` : '').join('');

  // repetições, uma por uma
  $('r-qual').hidden = !R.qual.length;
  const iq = { ok: 'ok', leve: 'ex', atencao: 'ex', erro: 'x' };
  $('r-qual-l').innerHTML = R.qual.map(q => `<button class="rq ${q.status}" data-t="${q.t}" aria-label="Repetição ${q.n}: ${q.erros.length ? esc(q.erros.join(', ')) : 'certa'}"><b>${q.n}</b>${ic(iq[q.status])}</button>`).join('');
  const nOk = R.qual.filter(q => q.status === 'ok').length;
  $('r-qual-leg').textContent = R.qual.length ? `${nOk} de ${R.qual.length} certas` : '';
  $('r-qual-l').onclick = e => { const b = e.target.closest('[data-t]'); if (b) irVideo(R.princ, +b.dataset.t); };

  // diagnóstico: o que arrumar (em ordem) / o que acertei
  $('n-err').textContent = ruins.length; $('n-ok').textContent = bons.length;
  const porque = c => c.detalhe || c.musculos || c.risco ? `<details><summary>Por que isso importa</summary><dl>
        ${c.detalhe ? `<dd>${esc(c.detalhe)}</dd>` : ''}${c.musculos ? `<dt>Músculos</dt><dd>${esc(c.musculos)}</dd>` : ''}${c.risco ? `<dt>Risco</dt><dd>${esc(c.risco)}</dd>` : ''}<dt>Medido</dt><dd>${esc(c.valor)} · ideal ${esc(c.ideal)}</dd></dl></details>` : '';
  const verVideo = c => c.t != null ? `<button class="link ver" data-v="${c.vista}" data-t="${c.t}">Ver no meu vídeo ›</button>` : '';
  const cartao = (c, i) => i === 0
    ? `<div class="erro-c ${c.status}"><img class="foto" data-foto="${i}" alt="Seu corpo no momento do erro: ${esc(c.titulo)}" hidden><div class="corpo-c">
        <div class="lin"><span class="num">${i + 1}</span><div><h3>${esc(c.titulo)}</h3><span class="sev">${SEV[c.status]}</span></div></div>
        <div class="faca">${ic('ok')}<span><small>COMO ARRUMAR</small>${esc(c.dica)}</span></div>${porque(c)}${verVideo(c)}</div></div>`
    : `<div class="erro-c ${c.status}"><div class="compacto" data-comp="${i}" style="grid-template-columns:minmax(0,1fr)"><img class="foto" data-foto="${i}" alt="Momento do erro: ${esc(c.titulo)}" hidden><div>
        <div class="lin"><span class="num">${i + 1}</span><div><h3 style="font-size:17px">${esc(c.titulo)}</h3><span class="sev">${SEV[c.status]}</span></div></div>
        <div class="faca">${ic('ok')}<span>${esc(c.dica)}</span></div>${porque(c)}${verVideo(c)}</div></div></div>`;
  $('d-err').innerHTML = (!R.nReps ? `<div class="erro-c"><div class="corpo-c"><div class="lin"><span class="num">!</span><div><h3>Não consegui contar as repetições</h3></div></div><div class="faca">${ic('ok')}<span>Deixe o corpo inteiro dentro do contorno, com o celular parado, e faça pelo menos 3 repetições.</span></div></div></div>`
    : !ruins.length ? '<div class="vazio">Nenhum erro encontrado. Execução limpa!</div>'
    : ruins.map(cartao).join(''))
    + (R.naoViu.length ? `<div class="naoviu">${ic('olho')}<span>Não deu para ver ${esc(lista(R.naoViu))}, então não avaliei essa parte. Deixe o corpo todo no quadro.</span></div>` : '');
  $('d-ok').innerHTML = bons.length ? '<div class="ok-l">' + bons.map(c => `<div class="ok-i"><span class="i">${ic('ok')}</span><div><b>${esc(c.nome)}</b><small>Ideal: ${esc(c.ideal)}</small></div><span class="val">${esc(c.valor)}</span></div>`).join('') + '</div>' : '<p class="nota-txt">Ainda nenhum item certo. Comece pelo número 1 da lista.</p>';
  $('r-notas').innerHTML = R.notas.map(n => `<p class="nota-txt">${esc(n)}</p>`).join('');
  $('d-err').onclick = e => { const b = e.target.closest('[data-t]'); if (b) irVideo(b.dataset.v, +b.dataset.t); };
  $('d-seg').firstElementChild.click();
  fotosDosErros(ruins);

  // músculos
  const alvo = R.musculos.filter(m => m.alvo), demais = R.musculos.filter(m => m.estado === 'demais'), pouco = R.musculos.filter(m => m.estado === 'pouco');
  $('m-frase').textContent = demais.length ? `O exercício é para ${lista(alvo.map(m => m.nome.toLowerCase()))}, mas ${lista(demais.map(m => m.nome.toLowerCase()))} ${demais.length > 1 ? 'estão' : 'está'} trabalhando demais.`
    : pouco.length ? `${lista(pouco.map(m => m.nome))} ${pouco.length > 1 ? 'estão' : 'está'} trabalhando menos do que deveria.` : `${lista(alvo.map(m => m.nome))}: trabalhando como deveria.`;
  $('r-corpo').innerHTML = corpoSVG(R.musculos);
  const rotulo = { alvo: 'deveria trabalhar · ok', pouco: 'deveria trabalhar · está pouco', demais: 'trabalhando demais', normal: 'ajudando' };
  $('r-musc').innerHTML = R.musculos.map(m => `<div class="mrow"><span>${esc(m.nome)}<small>${rotulo[m.estado]}</small></span><div class="barra"><i class="${m.estado}" style="width:${m.pct}%"></i></div><b>${m.pct}%</b></div>`).join('');

  // movimento: a repetição do usuário que mostra o erro principal de lado
  const lat = R.por.lateral;
  let seq = null, errosLat = [];
  if (lat?.reps.length && slots.lateral) {
    errosLat = R.checks.filter(c => c.vista === 'lateral' && !['ok', 'info'].includes(c.status));
    const c = errosLat.find(c => c.reps.length);
    const rep = lat.reps.find(r => c?.reps.includes(r.n)) || lat.reps[Math.floor(lat.reps.length / 2)];
    seq = repDoUsuario(ex, slots.lateral.F, rep, lat.serie);
  }
  animCfg = { seq, erros: errosLat.filter(c => c.status !== 'leve').slice(0, 2), modo: seq ? 'sobrepor' : 'certo', vel: 1 };

  // vídeo
  $('r-vistas').innerHTML = R.vistas.map(v => `<button data-v="${v}">${E.vistas[v].nome}</button>`).join('');
  $('r-vistas').hidden = R.vistas.length < 2;
  $('r-vistas').onclick = e => { const b = e.target.closest('[data-v]'); if (b) mostraVideo(b.dataset.v); };
  vistaVideo = R.princ || R.vistas[0];

  tela('res');
  abreAba('diag');
  salvaHist();
  iniciaIA();
}

// fotos do momento de cada erro, recortadas em volta do corpo
let fotoGeracao = 0;
async function fotosDosErros(ruins) {
  const g = ++fotoGeracao;
  const videos = {};
  for (let i = 0; i < ruins.length; i++) {
    const c = ruins[i], s = slots[c.vista];
    if (c.i == null || !s?.url || !s.F[c.i]?.p) continue;
    try {
      if (!videos[c.vista]) { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = s.url; await preparaVideo(v); videos[c.vista] = v; }
      const v = videos[c.vista];
      await busca(v, s.F[c.i].t);
      if (g !== fotoGeracao) return;
      const url = await recorte(v, s.F[c.i], s.W, s.H, i === 0 ? 640 : 240, i === 0 ? 400 : 240, new Set(c.seg), true);
      const img = document.querySelector(`[data-foto="${i}"]`);
      if (img && url) { img.src = url; img.hidden = false; const cp = document.querySelector(`[data-comp="${i}"]`); if (cp) cp.style.gridTemplateColumns = ''; }
    } catch (e) { }
  }
}

function iniciaAnim() {
  if (anim || !animCfg) return;
  const E = EXERCICIOS[ex], c = $('anim');
  const alturas = { flexao: [240, 400], agachamento: [300, 500], abdominal: [210, 370], rosca: [320, 540] }[ex];
  const ajusta = () => { c.style.height = (animCfg.modo === 'lado' ? alturas[1] : alturas[0]) + 'px'; };
  ajusta();
  anim = criaAnimacao(c, ex, { alvo: E.alvo, demais: R.musculos.filter(m => m.estado === 'demais').map(m => m.id), erros: animCfg.erros });
  anim.usuario(animCfg.seq);
  anim.velocidade(animCfg.vel);
  const pos = $('a-pos');
  anim.aoMudar(u => { pos.value = Math.round(u * 1000); });
  const txt = {
    certo: 'O boneco faz o movimento certo. Em verde, os músculos que devem trabalhar.',
    sobrepor: 'Vermelho: você, na repetição que mostra o erro. Verde transparente: onde o corpo deveria estar, no mesmo ritmo.',
    lado: 'Em cima o jeito certo, embaixo você. Os círculos vermelhos mostram onde está o erro.'
  };
  const modo = m => {
    animCfg.modo = m; ajusta(); anim.modo(m);
    for (const b of $('anim-modo').children) b.setAttribute('aria-pressed', b.dataset.m === m);
    $('anim-txt').textContent = animCfg.seq || m === 'certo' ? txt[m] : 'Para comparar com o seu movimento, grave o vídeo de lado.';
  };
  for (const b of $('anim-modo').children) b.disabled = b.dataset.m !== 'certo' && !animCfg.seq;
  $('anim-modo').onclick = e => { const b = e.target.closest('[data-m]'); if (b && !b.disabled) modo(b.dataset.m); };
  $('a-play').onclick = () => { anim.tocar(!anim.tocando); $('a-play').innerHTML = ic(anim.tocando ? 'pause' : 'play'); };
  $('a-play').innerHTML = ic('pause');
  pos.oninput = () => { anim.tocar(false); $('a-play').innerHTML = ic('play'); anim.posicao(pos.value / 1000); };
  $('a-vel').onclick = () => { animCfg.vel = animCfg.vel === 1 ? .5 : animCfg.vel === .5 ? .25 : 1; anim.velocidade(animCfg.vel); $('a-vel').textContent = virg(animCfg.vel) + 'x'; };
  $('a-vel').textContent = virg(animCfg.vel) + 'x';
  modo(animCfg.modo);
}

async function mostraVideo(vista, tIr) {
  const s = slots[vista], A = R.por[vista];
  if (!s || !A) return;
  vistaVideo = vista;
  for (const b of $('r-vistas').children) b.setAttribute('aria-pressed', b.dataset.v === vista);
  pararVideo();
  const F = s.F;
  const v = $('r-vid'), cv = $('r-cv'), pal = $('r-palco');
  pal.hidden = !s.url;
  pal.style.aspectRatio = s.W + ' / ' + s.H; pal.style.maxWidth = `min(100%, calc(62vh * ${s.W / s.H}))`;
  const sc = Math.min(1, 1080 / Math.max(s.W, s.H));
  cv.width = Math.round(s.W * sc); cv.height = Math.round(s.H * sc);
  const ctx = cv.getContext('2d');
  const idxT = t => { let lo = 0, hi = F.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (F[m].t < t) lo = m + 1; else hi = m; } return lo; };
  const checks = R.checks.filter(c => c.vista === vista && !['ok', 'info'].includes(c.status));
  const desenhaAgora = () => {
    const i = idxT(v.currentTime), rep = A.reps.find(r => i >= r.a && i <= r.c), verm = new Set();
    if (rep) for (const c of checks) if (c.reps.includes(rep.n)) c.seg.forEach(x => verm.add(x));
    ctx.clearRect(0, 0, cv.width, cv.height);
    desenha(ctx, F[i], sc, sc, verm, Math.max(3, cv.width / 160));
    const val = A.serie[i], bd = $('r-badge');
    bd.hidden = !Number.isFinite(val);
    if (Number.isFinite(val)) bd.textContent = `${A.nomeSerie} ${Math.round(val)}°${rep ? ' · rep ' + rep.n : ''}`;
  };
  const loop = () => { desenhaAgora(); if (!v.paused && !v.ended) raf = requestAnimationFrame(loop); };
  v.onplay = () => { cancelAnimationFrame(raf); loop(); };
  v.onseeked = v.onloadeddata = v.onpause = desenhaAgora;
  $('r-reps').innerHTML = A.reps.map(r => {
    const cs = checks.filter(c => c.reps.includes(r.n));
    const cls = cs.some(c => c.status === 'erro') ? 'mal' : cs.some(c => c.status === 'atencao') ? 'meio' : '';
    return `<button class="rep ${cls}" data-t="${r.t}">Rep ${r.n}</button>`;
  }).join('');
  $('r-reps').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { v.pause(); v.currentTime = +b.dataset.t; } };
  if (!s.url) return;
  if (v.dataset.src !== s.url) { v.src = s.url; v.dataset.src = s.url; await preparaVideo(v); }
  const t = tIr ?? A.reps[0]?.t;
  if (t != null) await busca(v, t);
  desenhaAgora();
}

// ---------- comentário com IA (só dentro do Claude)
const usaSample = (async () => { try { sample = await window.claude?.use?.('sample'); } catch (e) { sample = null; } return sample; })();
async function iniciaIA() {
  await usaSample;
  const box = $('ia');
  box.hidden = !sample || !R.nReps;
  if (box.hidden) return;
  box.innerHTML = '<p class="status" style="margin:0"><span class="spin"></span>A IA está revisando sua execução…</p>';
  const dados = { exercicio: EXERCICIOS[ex].nome, cameras: R.vistas, repeticoes: R.nReps, aluno: { peso_kg: perfil.peso || null, altura_cm: perfil.alt || null, idade: perfil.idade || null, nivel: perfil.nivel || null }, checagens: R.checks.filter(c => c.status !== 'info').map(c => ({ item: c.nome, status: c.status, valor: c.valor, ideal: c.ideal, problema: c.status !== 'ok' ? c.titulo : undefined })), musculos_pct: R.musculos.map(m => ({ musculo: m.nome, pct: m.pct, estado: m.estado })) };
  try {
    const r = await sample.json(`Você é personal trainer e fisioterapeuta. Com base nestas medições automáticas de ${dados.exercicio}, escreva um diagnóstico MUITO curto e prático em português do Brasil, falando com o aluno ("você"). JSON: {"resumo":"1 frase","exercicio_corretivo":"nome + como fazer em 1 frase"}\n\n${JSON.stringify(dados)}`, { modelTier: 'default' });
    box.innerHTML = `<b>Comentário da IA</b><p style="margin:6px 0 0">${esc(r.resumo)}</p><p class="nota-txt"><b>Exercício corretivo:</b> ${esc(r.exercicio_corretivo)}</p>`;
  } catch (e) { box.hidden = true; }
}

$('r-refazer').addEventListener('click', () => { pararVideo(); mostraGravar(); });

// ---------- histórico e evolução
const HK = 'neurofit-hist';
function lerHist() { try { return JSON.parse(localStorage.getItem(HK)) || []; } catch (e) { return []; } }
const chaveEx = x => EXERCICIOS[x.ex] ? x.ex : Object.keys(EXERCICIOS).find(k => EXERCICIOS[k].nome === x.ex) || x.ex;
function salvaHist() {
  try {
    const h = lerHist();
    h.unshift({ id: Date.now(), ts: Date.now(), ex, reps: R.nReps, nota: R.nota, kcal: R.kcal ? Math.round(R.kcal * 10) / 10 : null, erro: R.checks.find(c => !['ok', 'info'].includes(c.status))?.titulo || 'sem erros' });
    localStorage.setItem(HK, JSON.stringify(h.slice(0, 60)));
  } catch (e) { }
}
const quando = x => x.ts ? new Date(x.ts).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : x.quando || '';
function linhaHist(x, i, arr) {
  const k = chaveEx(x), n = x.nota;
  const ant = arr?.slice(i + 1).find(y => chaveEx(y) === k && y.nota != null);
  const tend = n != null && ant ? Math.round((n - ant.nota) * 10) / 10 : null;
  const cls = n == null ? 'm' : n >= 8.5 ? '' : n >= 6 ? 'm' : 'r';
  return `<div class="hrow"><span class="nb ${cls}">${n == null ? '–' : virg(n)}</span><div><b>${esc(EXERCICIOS[k]?.nome || k)}</b>${tend ? `<span class="tend" style="color:${tend > 0 ? 'var(--okT)' : 'var(--erroT)'}">${tend > 0 ? '▲' : '▼'} ${virg(Math.abs(tend))}</span>` : ''}<small>${esc(x.erro)} · ${esc(x.reps)} reps · ${esc(quando(x))}</small></div></div>`;
}
let filtroHist = 'todos';
function mostraHist() {
  const todos = lerHist(), h = filtroHist === 'todos' ? todos : todos.filter(x => chaveEx(x) === filtroHist);
  const notas = h.map(x => x.nota).filter(x => x != null);
  $('h-n').textContent = h.length;
  $('h-media').textContent = notas.length ? virg(Math.round(notas.reduce((a, b) => a + b, 0) / notas.length * 10) / 10) : '–';
  const kc = h.reduce((a, x) => a + (x.kcal || 0), 0);
  $('h-kcal').textContent = kc ? Math.round(kc) : '–';
  $('h-filtros').innerHTML = [['todos', 'Todos'], ...Object.entries(EXERCICIOS).map(([k, e]) => [k, e.nome])].map(([k, n]) => `<button data-f="${k}" aria-pressed="${k === filtroHist}">${n}</button>`).join('');
  $('h-lista').innerHTML = h.length ? h.map((x, i) => linhaHist(x, i, h)).join('') : '<p class="vazio-h">Nenhuma análise ainda. Grave um exercício para começar a acompanhar sua evolução.</p>';
}
$('h-filtros').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { filtroHist = b.dataset.f; mostraHist(); } });

// ---------- perfil
function mostraPerfil() {
  $('pf-nome').value = perfil.nome || ''; $('pf-peso').value = perfil.peso || ''; $('pf-alt').value = perfil.alt || ''; $('pf-idade').value = perfil.idade || '';
  for (const [id, k] of [['pf-sexo', 'sexo'], ['pf-nivel', 'nivel'], ['pf-prec', 'prec']]) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === perfil[k]);
  resumoPerfil();
}
function resumoPerfil() {
  const kg = +perfil.peso, cm = +perfil.alt;
  $('pf-resumo').hidden = !(kg > 0);
  if (kg > 0 && cm > 0) {
    const imc = kg / (cm / 100) ** 2;
    $('pf-imc').innerHTML = `${virg(imc.toFixed(1))}<small>IMC</small>`;
    $('pf-faixa').textContent = imc < 18.5 ? 'Abaixo do peso' : imc < 25 ? 'Peso normal' : imc < 30 ? 'Sobrepeso' : 'Obesidade';
    $('pf-marca').style.left = Math.max(0, Math.min(100, (imc - 15) / 20 * 100)) + '%'; $('pf-marca').hidden = false;
  } else { $('pf-imc').innerHTML = '–<small>IMC</small>'; $('pf-faixa').textContent = 'Coloque a altura para calcular'; $('pf-marca').hidden = true; }
  $('pf-gasto').innerHTML = kg > 0 ? Object.entries(EXERCICIOS).map(([k, e]) => `<div>${e.nome}<b>${virg(calorias(k, 60, kg).toFixed(1))} kcal/min</b></div>`).join('') : '';
  $('pf-prec-txt').textContent = perfil.prec === 'rap' ? 'Leitura mais leve e rápida, mas erra mais com movimentos rápidos ou pouca luz.' : 'Usa a IA de visão mais precisa para ler os vídeos (baixa 30 MB uma vez). A análise demora um pouco mais, mas o esqueleto acompanha melhor o seu corpo.';
  mostraInicio();
}
let salvoT = 0;
const avisaSalvo = () => { $('pf-salvo').textContent = '✓ Salvo'; clearTimeout(salvoT); salvoT = setTimeout(() => $('pf-salvo').textContent = '', 1800); };
for (const [id, k] of [['pf-nome', 'nome'], ['pf-peso', 'peso'], ['pf-alt', 'alt'], ['pf-idade', 'idade']]) $(id).addEventListener('input', e => { perfil[k] = e.target.value.trim(); salvaPerfil(); resumoPerfil(); avisaSalvo(); });
for (const [id, k] of [['pf-sexo', 'sexo'], ['pf-nivel', 'nivel'], ['pf-prec', 'prec']]) $(id).addEventListener('click', e => {
  const b = e.target.closest('[data-v]'); if (!b) return;
  perfil[k] = b.dataset.v; salvaPerfil();
  for (const x of $(id).children) x.setAttribute('aria-pressed', x === b);
  resumoPerfil(); avisaSalvo();
});
$('pf-limpar').addEventListener('click', () => { if (confirm('Apagar todo o histórico de análises deste celular?')) { localStorage.removeItem(HK); toast('Histórico apagado.'); mostraInicio(); } });

tela('inicio');
}

import { FilesetResolver, PoseLandmarker } from './vendor/vision_bundle.mjs';
import { EXERCICIOS, MUSC, SEG, analisa, anguloAoVivo, contaAoVivo } from './analise.js';
import { corpoSVG, criaAnimacao, repDoUsuario } from './corpo.js';

{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ic = (n, cls = 'ic') => `<svg class="${cls}"><use href="#i-${n}"/></svg>`;
const FPS = 12, MAXSEG = 90;
let modelo = null, modeloPronto = null;
let ex = 'flexao', R = null, sample = null, anim = null;
let slots = { lateral: null, frontal: null };
let W = 0, H = 0; // tamanho do vídeo em uso
let cancelado = false;

// ---------- desenhos
const FIG = {
  flexao: '<line class="chao" x1="4" y1="46" x2="74" y2="46"/><g class="fig"><circle class="hd" cx="12" cy="24" r="5"/><path d="M19 28 L68 42 M20 29 L22 45"/></g>',
  agachamento: '<line class="chao" x1="4" y1="49" x2="74" y2="49"/><g class="fig"><circle class="hd" cx="42" cy="8" r="5"/><path d="M40 15 L32 31 L49 33 L43 47 M39 19 L58 23"/></g>',
  abdominal: '<line class="chao" x1="4" y1="46" x2="74" y2="46"/><g class="fig"><circle class="hd" cx="16" cy="24" r="5"/><path d="M22 29 L42 43 L54 28 L66 44 M22 29 L32 26"/></g>'
};
const CENA = {
  'flexao-lateral': '<svg viewBox="0 0 160 120"><line x1="10" y1="96" x2="150" y2="96" stroke="#334155" stroke-width="3"/><g class="fig"><circle class="hd" cx="122" cy="58" r="8"/><path d="M112 64 L24 88 M110 65 L112 94"/></g></svg>',
  'flexao-frontal': '<svg viewBox="0 0 160 120"><g class="fig"><path d="M74 40 L76 20 M86 40 L84 20 M64 74 L74 40 L86 40 L96 74 Z M64 74 L48 84 L54 104 M96 74 L112 84 L106 104"/><circle class="hd" cx="80" cy="92" r="10"/></g></svg>',
  'agachamento-lateral': '<svg viewBox="0 0 160 120"><line x1="30" y1="110" x2="130" y2="110" stroke="#334155" stroke-width="3"/><g class="fig"><circle class="hd" cx="82" cy="20" r="8"/><path d="M80 30 L64 64 L94 68 L84 108 M78 36 L110 44"/></g></svg>',
  'agachamento-frontal': '<svg viewBox="0 0 160 120"><g class="fig"><circle class="hd" cx="80" cy="16" r="8"/><path d="M66 30 L94 30 L90 62 L70 62 Z M70 62 L58 82 L66 108 M90 62 L102 82 L94 108 M66 30 L72 50 M94 30 L88 50"/></g></svg>',
  'abdominal-lateral': '<svg viewBox="0 0 160 120"><line x1="10" y1="96" x2="150" y2="96" stroke="#334155" stroke-width="3"/><g class="fig"><circle class="hd" cx="36" cy="62" r="8"/><path d="M44 68 L80 92 L104 64 L128 94 M46 70 L62 64"/></g></svg>',
  'abdominal-frontal': '<svg viewBox="0 0 160 120"><g class="fig"><circle class="hd" cx="80" cy="22" r="9"/><path d="M60 36 L100 36 L94 70 L66 70 Z M66 70 L52 96 L66 108 M94 70 L108 96 L94 108 M60 36 L72 54 M100 36 L88 54"/></g></svg>'
};

// ---------- telas
function tela(id) {
  if (id !== 'res') paraAnim();
  document.querySelectorAll('.tela').forEach(t => t.classList.toggle('on', t.id === 't-' + id));
  scrollTo(0, 0);
}
$('exs').innerHTML = Object.entries(EXERCICIOS).map(([k, e]) => `<button class="ex" data-ex="${k}"><span class="tile"><svg viewBox="0 0 78 54" aria-hidden="true">${FIG[k]}</svg></span><span><b>${e.nome}</b><span>${e.alvo.map(m => MUSC[m]).join(' e ')}</span></span>${ic('seta')}</button>`).join('');
$('hero-corpo').innerHTML = corpoSVG([{ id: 'peito', pct: 40, alvo: true, estado: 'alvo' }, { id: 'abdomen', pct: 30, alvo: true, estado: 'alvo' }, { id: 'quadriceps', pct: 35, alvo: true, estado: 'alvo' }, { id: 'gluteos', pct: 30, alvo: true, estado: 'alvo' }, { id: 'ombro', pct: 30, estado: 'demais' }]);
$('exs').addEventListener('click', e => {
  const b = e.target.closest('[data-ex]'); if (!b) return;
  if (b.dataset.ex !== ex) slots = { lateral: null, frontal: null };
  ex = b.dataset.ex; mostraGravar();
});
document.addEventListener('click', e => {
  if (e.target.closest('#home,[data-home]')) { pararVideo(); if (stream) fechaCamera(); tela('inicio'); mostraHist(); }
});

function mostraGravar() {
  const E = EXERCICIOS[ex];
  $('g-tit').textContent = E.nome;
  $('slots').innerHTML = Object.entries(E.vistas).map(([v, V]) => {
    const s = slots[v];
    return `<div class="slot ${s ? 'cheio' : ''}" data-v="${v}">
      <div class="cab"><b>${V.nome}</b>${s ? `<span class="tag ok">Pronto</span>` : ''}</div>
      <div class="prev" data-arrasta="${s ? v : ''}">${s?.thumb ? `<img src="${s.thumb}" alt="Prévia do vídeo ${V.nome.toLowerCase()}"><span class="arraste">Segure e arraste para trocar</span>` : CENA[ex + '-' + v]}</div>
      <p>${s ? `${s.reps} repetiç${s.reps === 1 ? 'ão' : 'ões'} lida${s.reps === 1 ? '' : 's'}` : esc(V.dica)}</p>
      <div class="bts"><button class="cam" data-cam="${v}">${ic('cam')}${s ? 'Gravar de novo' : 'Gravar'}</button><label class="btn">${ic('gal')}Galeria<input type="file" accept="video/*" data-gal="${v}"></label></div>
    </div>`;
  }).join('');
  const n = Object.values(slots).filter(Boolean).length;
  $('trocar').hidden = !n || Object.keys(E.vistas).length < 2;
  $('b-analisar').disabled = !n;
  $('b-analisar-txt').textContent = !n ? 'Adicione pelo menos um vídeo' : n === 1 && Object.keys(E.vistas).length > 1 ? 'Com o outro ângulo a análise fica mais completa' : 'Tudo pronto';
  tela('gravar');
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

// ---------- modelo de pose
function setSt(c, txt) {
  for (const s of [$('st-modelo'), $('st-mini')]) s.querySelector('.dot').className = 'dot ' + c;
  $('st-modelo').lastElementChild.textContent = txt;
  $('st-mini').title = txt;
}
function carregaModelo() {
  if (modeloPronto) return modeloPronto;
  modeloPronto = (async () => {
    const files = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
    const b64 = await (await fetch(new URL('./vendor/pose-modelo.txt', import.meta.url))).text();
    const bin = atob(b64.trim()), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    let erro;
    for (const delegate of ['GPU', 'CPU']) {
      try {
        modelo = await PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetBuffer: buf, delegate },
          runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5
        });
        return modelo;
      } catch (e) { erro = e; }
    }
    throw erro;
  })();
  modeloPronto.then(() => setSt('ok', 'IA de visão pronta'), e => { modeloPronto = null; setSt('err', 'Não consegui carregar a IA de visão: ' + (e?.message || e)); });
  return modeloPronto;
}
carregaModelo();

// ---------- utilidades de vídeo
const espera = (el, ev, ms = 4000) => new Promise(r => { const t = setTimeout(r, ms); el.addEventListener(ev, () => { clearTimeout(t); r(); }, { once: true }); });
async function busca(v, t) { if (Math.abs(v.currentTime - t) < 1e-4) return; const p = espera(v, 'seeked'); v.currentTime = t; await p; }
async function preparaVideo(v) {
  if (v.readyState < 2) await espera(v, 'loadeddata', 10000);
  if (!Number.isFinite(v.duration)) { const p = espera(v, 'durationchange', 3000); v.currentTime = 1e7; await p; await busca(v, 0); }
  try { await v.play(); v.pause(); } catch (e) { }
}
const quadro = (t, r) => { const lm = r.landmarks?.[0], wl = r.worldLandmarks?.[0]; return lm && wl ? { t, p: lm.map(q => [q.x * W, q.y * H, q.visibility ?? 1]), w: wl.map(q => [q.x, q.y, q.z]) } : { t }; };

function desenha(ctx, f, sx, sy, verm = new Set(), lw = 4) {
  if (!f?.p) return;
  ctx.lineCap = 'round';
  const P = i => [f.p[i][0] * sx, f.p[i][1] * sy];
  for (const [a, b] of SEG) {
    if (f.p[a][2] < .3 || f.p[b][2] < .3) continue;
    const ruim = verm.has(a) || verm.has(b);
    const [x1, y1] = P(a), [x2, y2] = P(b);
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = lw + 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = ruim ? '#ef4444' : '#22d3a0'; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  for (let i = 11; i < 33; i++) {
    if (f.p[i][2] < .3 || (i > 16 && i < 23)) continue;
    const [x, y] = P(i);
    ctx.fillStyle = verm.has(i) ? '#ef4444' : '#1463ff';
    ctx.beginPath(); ctx.arc(x, y, lw * 1.1, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, lw * .45, 0, 7); ctx.fill();
  }
}
async function miniatura(F, url) {
  const meio = F.filter(f => f.p)[Math.floor(F.filter(f => f.p).length / 2)];
  if (!meio || !url) return null;
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = url;
  await preparaVideo(v); await busca(v, meio.t);
  const sc = 320 / Math.max(W, H), c = document.createElement('canvas'); c.width = Math.round(W * sc); c.height = Math.round(H * sc);
  const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0, c.width, c.height); desenha(ctx, meio, sc, sc, new Set(), 2.5);
  const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .8));
  return b ? URL.createObjectURL(b) : null;
}
async function guardaSlot(vista, F, url) {
  const reps = contaAoVivo(ex, vista, F);
  if (slots[vista]?.url && slots[vista].url !== url) URL.revokeObjectURL(slots[vista].url);
  slots[vista] = { F, url, W, H, reps, thumb: await miniatura(F, url) };
  mostraGravar();
}

// ---------- vídeo da galeria
async function processaArquivo(file, vista) {
  cancelado = false;
  tela('proc');
  $('p-tit').textContent = 'Lendo seu corpo: ' + EXERCICIOS[ex].vistas[vista].nome.toLowerCase();
  $('p-bar').style.width = '0%';
  const txt = t => $('p-txt').textContent = t;
  try {
    txt('Carregando a IA de visão…');
    await carregaModelo();
    const url = URL.createObjectURL(file);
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
    const F = []; let ts = 0;
    for (let i = 0; i < n; i++) {
      if (cancelado) return;
      const t = i / FPS + .001;
      await busca(v, t);
      ts = Math.max(ts + 1, Math.round(t * 1000));
      F.push(quadro(t, modelo.detectForVideo(v, ts)));
      if (i % 3 === 0) {
        ctx.drawImage(v, 0, 0, cv.width, cv.height); desenha(ctx, F[i], sc, sc);
        const pc = Math.round((i + 1) / n * 100);
        $('p-bar').style.width = pc + '%'; txt(`Marcando os pontos do corpo: ${pc}%`);
        await new Promise(r => setTimeout(r, 0));
      }
    }
    if (F.filter(f => f.p).length < F.length * .3) throw new Error('Não encontrei seu corpo na maior parte do vídeo. Confira a luz, a distância e se o corpo inteiro aparece.');
    await guardaSlot(vista, F, url);
  } catch (e) {
    txt(e?.message || String(e));
    $('p-st').querySelector('.spin')?.remove();
  }
}
$('p-cancel').addEventListener('click', () => { cancelado = true; mostraGravar(); });

// ---------- câmera em tela cheia
let stream = null, frente = false, gravando = false, rec = null, pedacos = [], t0 = 0, vivoRaf = 0, ultTs = 0, contagem = null, nF = 0, vistaCam = 'lateral', FC = [], emPeOk = false, zoomMin = null;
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
  $('c-nome').textContent = { flexao: 'Cotovelo', agachamento: 'Joelho', abdominal: 'Tronco' }[ex];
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
  try { await carregaModelo(); } catch (e) { return camErro('Não consegui carregar a IA de visão: ' + (e?.message || e)); }
  $('c-gravar').disabled = false;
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
    const agora = performance.now(), ts = Math.max(ultTs + 1, Math.round(agora)); ultTs = ts;
    let r = null;
    try { r = modelo.detectForVideo(v, ts); } catch (e) { }
    if (r) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      const f = quadro(0, r);
      desenha(ctx, f, 1, 1, new Set(), Math.max(4, Math.max(W, H) / 220));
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
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 3000000 } : undefined);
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
  tela('proc'); $('p-tit').textContent = 'Guardando o vídeo…'; $('p-txt').textContent = 'Quase pronto…'; $('p-bar').style.width = '100%';
  await guardaSlot(vistaCam, FC, pedacos.length ? URL.createObjectURL(new Blob(pedacos, { type: tipo })) : null);
}
$('c-gravar').addEventListener('click', () => gravando ? paraGravacao() : comecaGravacao());
$('c-voltar').addEventListener('click', () => { fechaCamera(); mostraGravar(); });
$('c-trocar').addEventListener('click', () => { if (gravando) return; fechaCamera(); frente = !frente; abreCamera(vistaCam); });

// ---------- resultado
let raf = 0, vistaVideo = 'lateral', animCfg = null;
function pararVideo() { cancelAnimationFrame(raf); const v = $('r-vid'); if (!v.paused) v.pause(); }
function paraAnim() { if (anim) { anim.para(); anim = null; } }
const SEV = { erro: 'Risco alto', atencao: 'Atenção', leve: 'Ajuste fino' };
const ICK = { ok: 'ok', leve: 'ex', atencao: 'ex', erro: 'x' };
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

function mostraResultado() {
  const E = EXERCICIOS[ex];
  const ruins = R.checks.filter(c => !['ok', 'info'].includes(c.status)), bons = R.checks.filter(c => c.status === 'ok');
  const nota = R.nota, temErro = ruins.some(c => c.status === 'erro');
  $('r-nota').innerHTML = nota == null ? '–' : `${String(nota).replace('.', ',')}<small>de 10</small>`;
  $('r-arco').style.strokeDashoffset = 264 * (1 - (nota || 0) / 10);
  $('r-veredito').textContent = nota == null ? 'Não deu para ler' : temErro ? 'Risco de lesão' : nota >= 8.5 ? 'Execução boa' : 'Precisa ajustar';
  $('r-veredito').style.color = nota == null ? '#fff' : temErro ? '#fca5a5' : nota >= 8.5 ? '#6ee7b7' : '#fcd34d';
  $('r-sub').textContent = nota == null ? 'Grave de novo seguindo o contorno na câmera.' : `${E.nome} · ${R.nReps} repetiç${R.nReps === 1 ? 'ão' : 'ões'}`;
  $('r-chips').innerHTML = Object.entries(E.vistas).map(([v, V]) => `<span class="chip">${V.nome} ${R.vistas.includes(v) ? '✓' : '–'}</span>`).join('');

  // diagnóstico: o que errei / o que acertei
  $('n-err').textContent = ruins.length; $('n-ok').textContent = bons.length;
  const p1 = ruins[0];
  const itemErro = (c, i) => `<div class="item ${c.status}"><span class="i">${ic(ICK[c.status])}</span><div>
      <h3>${esc(c.titulo)}<span class="val">${esc(c.valor)}</span></h3>
      <div class="faca">${ic('dica')}<span>${esc(c.dica)}</span></div>
      ${c.detalhe || c.musculos || c.risco ? `<details><summary>Por que isso importa</summary><dl>
        ${c.detalhe ? `<dd>${esc(c.detalhe)}</dd>` : ''}${c.musculos ? `<dt>Músculos</dt><dd>${esc(c.musculos)}</dd>` : ''}${c.risco ? `<dt>Risco</dt><dd>${esc(c.risco)}</dd>` : ''}${c.status !== 'leve' ? `<dt>Ideal</dt><dd>${esc(c.ideal)}</dd>` : ''}</dl></details>` : ''}
      ${c.t != null ? `<button class="link ver" data-v="${c.vista}" data-t="${c.t}">Ver no meu vídeo ›</button>` : ''}
    </div></div>`;
  $('d-err').innerHTML = !R.nReps ? `<div class="primeiro"><small>NÃO CONSEGUI LER</small><h3>As repetições não foram detectadas</h3><div class="faca">${ic('dica')}<span>Deixe o corpo inteiro dentro do contorno, com o celular parado, e faça pelo menos 3 repetições.</span></div></div>`
    : !ruins.length ? '<div class="vazio">Nenhum erro encontrado. Execução limpa!</div>'
    : `<div class="primeiro"><small>CORRIJA PRIMEIRO</small><h3>${esc(p1.titulo)}</h3><div class="faca">${ic('dica')}<span>${esc(p1.dica)}</span></div>${p1.t != null ? `<button class="link ver" data-v="${p1.vista}" data-t="${p1.t}">Ver no meu vídeo ›</button>` : ''}</div>`
      + (ruins.length > 1 ? `<h3 style="margin:18px 0 0">Também corrigir</h3>` + ruins.slice(1).map(itemErro).join('') : '');
  $('d-ok').innerHTML = bons.length ? bons.map(c => `<div class="item ok"><span class="i">${ic('ok')}</span><div><h3>${esc(c.nome)}<span class="val">${esc(c.valor)}</span></h3><p class="nota-txt" style="margin:2px 0 0">Ideal: ${esc(c.ideal)}</p></div></div>`).join('') : '<p class="nota-txt">Ainda nenhum item certo. Comece pelo primeiro erro da lista.</p>';
  $('r-notas').innerHTML = R.notas.map(n => `<p class="nota-txt">${esc(n)}</p>`).join('');
  $('d-err').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { vistaVideo = b.dataset.v; abreAba('vid'); mostraVideo(b.dataset.v, +b.dataset.t); } };
  $('d-seg').firstElementChild.click();

  // músculos
  const alvo = R.musculos.filter(m => m.alvo), demais = R.musculos.filter(m => m.estado === 'demais'), pouco = R.musculos.filter(m => m.estado === 'pouco');
  $('m-frase').textContent = demais.length ? `O exercício é para ${lista(alvo.map(m => m.nome.toLowerCase()))}, mas ${lista(demais.map(m => m.nome.toLowerCase()))} ${demais.length > 1 ? 'estão' : 'está'} trabalhando demais.`
    : pouco.length ? `${lista(pouco.map(m => m.nome))} ${pouco.length > 1 ? 'estão' : 'está'} trabalhando menos do que deveria.` : `${lista(alvo.map(m => m.nome))}: trabalhando como deveria.`;
  $('r-corpo').innerHTML = corpoSVG(R.musculos);
  const rotulo = { alvo: 'deveria trabalhar · ok', pouco: 'deveria trabalhar · está pouco', demais: 'trabalhando demais', normal: 'ajudando' };
  $('r-musc').innerHTML = R.musculos.map(m => `<div class="mrow"><span>${esc(m.nome)}<small>${rotulo[m.estado]}</small></span><div class="barra"><i class="${m.estado}" style="width:${m.pct}%"></i></div><b>${m.pct}%</b></div>`).join('');

  // movimento: prepara a repetição do usuário para comparar
  const lat = R.por.lateral;
  let seq = null, errosLat = [];
  if (lat?.reps.length) {
    errosLat = R.checks.filter(c => c.vista === 'lateral' && !['ok', 'info'].includes(c.status));
    const c = errosLat.find(c => c.reps.length);
    const rep = lat.reps.find(r => c?.reps.includes(r.n)) || lat.reps[0];
    seq = repDoUsuario(ex, slots.lateral.F, lat.lado, rep, lat.serie);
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

function iniciaAnim() {
  if (anim || !animCfg) return;
  const E = EXERCICIOS[ex], c = $('anim');
  const alturas = { flexao: [180, 330], agachamento: [280, 460], abdominal: [200, 360] }[ex];
  const ajusta = () => { c.style.height = (animCfg.modo === 'lado' ? alturas[1] : alturas[0]) + 'px'; };
  ajusta();
  anim = criaAnimacao(c, ex, { alvo: E.alvo, demais: R.musculos.filter(m => m.estado === 'demais').map(m => m.id), erros: animCfg.erros });
  anim.usuario(animCfg.seq);
  anim.velocidade(animCfg.vel);
  const pos = $('a-pos');
  anim.aoMudar(u => { pos.value = Math.round(u * 1000); });
  const txt = {
    certo: 'O boneco faz o movimento certo. Em verde, os músculos que devem trabalhar.',
    sobrepor: 'Boneco cinza: o jeito certo. Sombra vermelha: o seu movimento, no mesmo ritmo.',
    lado: 'Em cima o jeito certo, embaixo o seu. Os círculos vermelhos mostram onde está o erro.'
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
  $('a-vel').onclick = () => { animCfg.vel = animCfg.vel === 1 ? .5 : animCfg.vel === .5 ? .25 : 1; anim.velocidade(animCfg.vel); $('a-vel').textContent = String(animCfg.vel).replace('.', ',') + 'x'; };
  $('a-vel').textContent = String(animCfg.vel).replace('.', ',') + 'x';
  modo(animCfg.modo);
}

async function mostraVideo(vista, tIr) {
  const s = slots[vista], A = R.por[vista];
  if (!s || !A) return;
  vistaVideo = vista;
  for (const b of $('r-vistas').children) b.setAttribute('aria-pressed', b.dataset.v === vista);
  pararVideo();
  const F = s.F; W = s.W; H = s.H;
  const v = $('r-vid'), cv = $('r-cv'), pal = $('r-palco');
  pal.hidden = !s.url;
  pal.style.aspectRatio = W + ' / ' + H; pal.style.maxWidth = `min(100%, calc(62vh * ${W / H}))`;
  const sc = Math.min(1, 1080 / Math.max(W, H));
  cv.width = Math.round(W * sc); cv.height = Math.round(H * sc);
  const ctx = cv.getContext('2d');
  const idxT = t => { let lo = 0, hi = F.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (F[m].t < t) lo = m + 1; else hi = m; } return lo; };
  const checks = R.checks.filter(c => c.vista === vista && c.status !== 'ok');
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

// ---------- diagnóstico com IA (só dentro do Claude)
const usaSample = (async () => { try { sample = await window.claude?.use?.('sample'); } catch (e) { sample = null; } return sample; })();
async function iniciaIA() {
  await usaSample;
  const box = $('ia');
  box.hidden = !sample || !R.nReps;
  if (box.hidden) return;
  box.innerHTML = '<p class="status" style="margin:0"><span class="spin"></span>A IA está revisando sua execução…</p>';
  const dados = { exercicio: EXERCICIOS[ex].nome, cameras: R.vistas, repeticoes: R.nReps, checagens: R.checks.map(c => ({ item: c.nome, status: c.status, valor: c.valor, ideal: c.ideal, problema: c.status !== 'ok' ? c.titulo : undefined })), musculos_pct: R.musculos.map(m => ({ musculo: m.nome, pct: m.pct, estado: m.estado })) };
  try {
    const r = await sample.json(`Você é personal trainer e fisioterapeuta. Com base nestas medições automáticas de ${dados.exercicio}, escreva um diagnóstico MUITO curto e prático em português do Brasil, falando com o aluno ("você"). JSON: {"resumo":"1 frase","exercicio_corretivo":"nome + como fazer em 1 frase"}\n\n${JSON.stringify(dados)}`, { modelTier: 'default' });
    box.innerHTML = `<b>Comentário da IA</b><p style="margin:6px 0 0">${esc(r.resumo)}</p><p class="nota-txt"><b>Exercício corretivo:</b> ${esc(r.exercicio_corretivo)}</p>`;
  } catch (e) { box.hidden = true; }
}

$('r-refazer').addEventListener('click', () => { pararVideo(); mostraGravar(); });

// ---------- histórico local
const HK = 'neurofit-hist';
function lerHist() { try { return JSON.parse(localStorage.getItem(HK)) || []; } catch (e) { return []; } }
function salvaHist() {
  try {
    const h = lerHist();
    h.unshift({ id: Date.now(), quando: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), ex: EXERCICIOS[ex].nome, reps: R.nReps, nota: R.nota, erro: R.checks.find(c => c.status !== 'ok')?.titulo || 'sem erros' });
    localStorage.setItem(HK, JSON.stringify(h.slice(0, 30)));
  } catch (e) { }
}
function mostraHist() {
  const h = lerHist();
  $('hist').hidden = !h.length;
  $('hlist').innerHTML = h.slice(0, 6).map(x => `<div class="hrow"><div><b>${esc(x.ex)}</b> · ${esc(x.reps)} reps<br><span>${esc(x.erro)} · ${esc(x.quando)}</span></div><span class="nota-mini">${esc(x.nota ?? '–')}</span></div>`).join('');
}
mostraHist();
}

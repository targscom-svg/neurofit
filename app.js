import { FilesetResolver, PoseLandmarker } from './vendor/vision_bundle.mjs';
import { EXERCICIOS, SEG, analisa } from './analise.js';

{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const FPS = 12, MAXSEG = 90;
let modelo = null, modeloErro = null, modeloPronto = null;
let ex = 'flexao', vista = 'lateral', cancelado = false;
let F = [], R = null, W = 0, H = 0, urlVideo = null, momentos = [], iaRes = null, sample = null;

// ---------- desenhos das figuras
const FIG = {
  flexao: '<line class="chao" x1="8" y1="62" x2="112" y2="62"/><g class="fig"><circle class="hd" cx="18" cy="38" r="6"/><path d="M26 42 L104 58 M28 43 L30 61 M66 50"/></g>',
  agachamento: '<line class="chao" x1="8" y1="66" x2="112" y2="66"/><g class="fig"><circle class="hd" cx="62" cy="14" r="6"/><path d="M60 22 L50 44 L74 46 L66 64 M58 26 L84 32"/></g>',
  abdominal: '<line class="chao" x1="8" y1="62" x2="112" y2="62"/><g class="fig"><circle class="hd" cx="28" cy="36" r="6"/><path d="M36 42 L62 58 L80 40 L98 60 M36 42 L50 36"/></g>'
};
function cena() {
  const lat = vista === 'lateral';
  const fig = {
    'flexao-lateral': '<g class="fig"><circle class="hd" cx="62" cy="84" r="9"/><path d="M74 90 L238 116 M76 92 L80 124 M150 104"/></g><line class="chao" x1="40" y1="128" x2="260" y2="128"/>',
    'flexao-frontal': '<g class="fig"><path d="M74 66 L76 40 M86 66 L84 40 M66 112 L74 66 L86 66 L94 112 M66 112 L94 112 M66 112 L50 128 L56 152 M94 112 L110 128 L104 152"/><circle class="hd" cx="80" cy="134" r="11"/></g>',
    'agachamento-lateral': '<g class="fig"><circle class="hd" cx="92" cy="46" r="9"/><path d="M90 58 L74 104 L112 108 L98 146 M88 64 L126 74"/></g><line class="chao" x1="40" y1="148" x2="150" y2="148"/>',
    'agachamento-frontal': '<g class="fig"><circle class="hd" cx="80" cy="40" r="10"/><path d="M60 58 L100 58 L94 104 L66 104 Z M66 104 L52 128 L62 158 M94 104 L108 128 L98 158 M60 58 L70 84 M100 58 L90 84"/></g><line class="chao" x1="30" y1="160" x2="130" y2="160"/>',
    'abdominal-lateral': '<g class="fig"><circle class="hd" cx="98" cy="78" r="9"/><path d="M106 86 L144 118 L176 88 L206 120 M104 88 L122 82"/></g><line class="chao" x1="40" y1="122" x2="260" y2="122"/>'
  }[ex + '-' + vista];
  const tela = lat && ex !== 'agachamento'
    ? '<svg viewBox="0 0 300 180"><rect class="tela-cel" x="20" y="20" width="260" height="140" rx="16"/>' + fig + '</svg>'
    : '<svg viewBox="0 0 160 200"><rect class="tela-cel" x="20" y="10" width="120" height="180" rx="16"/>' + fig + '</svg>';
  return tela;
}

// ---------- telas
function tela(id) { document.querySelectorAll('.tela').forEach(t => t.classList.toggle('on', t.id === 't-' + id)); scrollTo(0, 0); }
$('exs').innerHTML = Object.entries(EXERCICIOS).map(([k, e]) => `<button class="ex" data-ex="${k}"><svg viewBox="0 0 120 72" aria-hidden="true">${FIG[k]}</svg><div><b>${e.nome}</b><span>Melhor ângulo: ${Object.values(e.vistas).find(v => v.rec).nome.toLowerCase()}</span></div></button>`).join('');
$('exs').addEventListener('click', e => { const b = e.target.closest('[data-ex]'); if (b) { ex = b.dataset.ex; vista = 'lateral'; mostraGravar(); } });
document.addEventListener('click', e => {
  if (e.target.closest('#home,[data-home],[data-volta]')) { pararVideo(); if (stream) fechaCamera(); tela('inicio'); mostraHist(); }
  if (e.target.closest('[data-volta-ex]')) { pararVideo(); mostraGravar(); }
});

function mostraGravar() {
  const E = EXERCICIOS[ex], V = E.vistas[vista];
  $('g-tit').textContent = 'Como filmar: ' + E.nome.toLowerCase();
  $('g-vistas').innerHTML = Object.entries(E.vistas).map(([k, v]) => `<button class="tab" data-v="${k}" aria-pressed="${k === vista}">${v.nome} <small>${v.rec ? '(recomendado)' : '(opcional)'}</small></button>`).join('');
  $('g-cena').innerHTML = cena();
  $('g-por').textContent = V.por;
  $('g-passos').innerHTML = V.passos.map(p => `<li>${esc(p)}</li>`).join('');
  tela('gravar');
}
$('g-vistas').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { vista = b.dataset.v; mostraGravar(); } });
for (const id of ['f-cam', 'f-gal']) $(id).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) processa(f); });

// ---------- modelo de pose
function carregaModelo() {
  if (modeloPronto) return modeloPronto;
  modeloPronto = (async () => {
    const files = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
    // o modelo vem em base64 (texto) e é decodificado aqui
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
  modeloPronto.then(() => setSt('ok', 'IA de visão pronta.'), e => { modeloErro = e; modeloPronto = null; setSt('err', 'Não consegui carregar a IA de visão: ' + (e?.message || e)); });
  return modeloPronto;
}
function setSt(c, txt) { const s = $('st-modelo'); s.querySelector('.dot').className = 'dot ' + c; s.lastElementChild.textContent = txt; }
carregaModelo();

// ---------- processamento do vídeo
const espera = (el, ev, ms = 4000) => new Promise(r => { const t = setTimeout(r, ms); el.addEventListener(ev, () => { clearTimeout(t); r(); }, { once: true }); });
const quadro = (t, r) => { const lm = r.landmarks?.[0], wl = r.worldLandmarks?.[0]; return lm && wl ? { t, p: lm.map(q => [q.x * W, q.y * H, q.visibility ?? 1]), w: wl.map(q => [q.x, q.y, q.z]) } : { t }; };
// vídeos gravados pelo navegador (webm) às vezes chegam sem duração; isso quebra a busca por tempo
async function preparaVideo(v) {
  if (v.readyState < 2) await espera(v, 'loadeddata', 10000);
  if (!Number.isFinite(v.duration)) { const p = espera(v, 'durationchange', 3000); v.currentTime = 1e7; await p; await busca(v, 0); }
  try { await v.play(); v.pause(); } catch (e) { }
}
async function busca(v, t) { if (Math.abs(v.currentTime - t) < 1e-4) return; const p = espera(v, 'seeked'); v.currentTime = t; await p; }

function desenha(ctx, f, w, h, sx, sy, verm = new Set(), lw = 4) {
  if (!f?.p) return;
  ctx.lineCap = 'round';
  const P = i => [f.p[i][0] * sx, f.p[i][1] * sy];
  for (const [a, b] of SEG) {
    if (f.p[a][2] < .3 || f.p[b][2] < .3) continue;
    const ruim = verm.has(a) || verm.has(b);
    const [x1, y1] = P(a), [x2, y2] = P(b);
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = lw + 3; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = ruim ? '#ff3b2f' : '#ffffff'; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  for (let i = 11; i < 33; i++) {
    if (f.p[i][2] < .3 || (i > 16 && i < 23)) continue;
    const [x, y] = P(i);
    ctx.fillStyle = verm.has(i) ? '#ff3b2f' : '#2457d6';
    ctx.beginPath(); ctx.arc(x, y, lw * 1.1, 0, 7); ctx.fill();
  }
}

async function processa(file) {
  cancelado = false;
  tela('proc');
  $('p-tit').textContent = 'Analisando: ' + EXERCICIOS[ex].nome.toLowerCase();
  $('p-bar').style.width = '0%';
  const txt = t => $('p-txt').textContent = t;
  try {
    txt('Carregando a IA de visão…');
    await carregaModelo();
    if (urlVideo) URL.revokeObjectURL(urlVideo);
    urlVideo = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = urlVideo;
    txt('Abrindo o vídeo…');
    await preparaVideo(v);
    if (!v.videoWidth) throw new Error('Não consegui abrir este vídeo. Tente gravar de novo ou escolher outro arquivo.');
    W = v.videoWidth; H = v.videoHeight;
    const dur = Math.min(v.duration || 0, MAXSEG);
    const n = Math.max(1, Math.floor(dur * FPS));
    const cv = $('p-cv'), sc = Math.min(1, 720 / Math.max(W, H));
    cv.width = Math.round(W * sc); cv.height = Math.round(H * sc);
    const ctx = cv.getContext('2d');
    F = []; let ts = 0;
    for (let i = 0; i < n; i++) {
      if (cancelado) return;
      const t = i / FPS + .001;
      await busca(v, t);
      ts = Math.max(ts + 1, Math.round(t * 1000));
      const r = modelo.detectForVideo(v, ts);
      const lm = r.landmarks?.[0], wl = r.worldLandmarks?.[0];
      F.push(quadro(t, r));
      if (i % 3 === 0) {
        ctx.drawImage(v, 0, 0, cv.width, cv.height);
        desenha(ctx, F[i], W, H, sc, sc);
        $('p-bar').style.width = Math.round((i + 1) / n * 100) + '%';
        txt(`Marcando os pontos do corpo: ${Math.round((i + 1) / n * 100)}%`);
        await new Promise(r => setTimeout(r, 0));
      }
    }
    if (F.filter(f => f.p).length < F.length * .3) throw new Error('Não encontrei seu corpo na maior parte do vídeo. Confira a luz, a distância e se o corpo inteiro aparece.');
    txt('Calculando ângulos e repetições…');
    R = analisa(ex, vista, F);
    await mostraResultado();
  } catch (e) {
    $('p-txt').textContent = e?.message || String(e);
    $('p-st').querySelector('.spin')?.remove();
  }
}
$('p-cancel').addEventListener('click', () => { cancelado = true; mostraGravar(); });

// ---------- resultado
let raf = 0;
function pararVideo() { cancelAnimationFrame(raf); const v = $('r-vid'); if (!v.paused) v.pause(); }
const idxT = t => { let lo = 0, hi = F.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (F[m].t < t) lo = m + 1; else hi = m; } return lo; };
const durF = () => F.length ? F[F.length - 1].t : 1;
const SEV = { alto: 'Risco alto', medio: 'Atenção', baixo: 'Ajuste fino' };

async function mostraResultado() {
  histId = null;
  const E = EXERCICIOS[ex];
  $('r-tit').textContent = E.nome + ' · ' + E.vistas[vista].nome.toLowerCase();
  const nr = R.reps.length;
  $('r-nota').innerHTML = R.nota == null ? '–' : `${String(R.nota).replace('.', ',')}<small>/10</small>`;
  $('r-resumo').textContent = nr ? `${nr} repetiç${nr > 1 ? 'ões' : 'ão'} · ${R.erros.filter(e => e.sev !== 'baixo').length ? R.erros.length + ' ponto' + (R.erros.length > 1 ? 's' : '') + ' para corrigir' : R.erros.length ? 'só ajustes finos' : 'execução limpa'}` : 'Repetições não detectadas';
  $('r-sub').textContent = R.erros[0] ? 'Principal: ' + R.erros[0].titulo : (R.notas[0] || 'Nenhum erro importante encontrado.');

  // vídeo com esqueleto
  const v = $('r-vid'), cv = $('r-cv');
  const pal = $('r-palco');
  pal.hidden = !urlVideo;
  pal.style.aspectRatio = W + ' / ' + H;
  pal.style.maxWidth = `min(100%, calc(70vh * ${W / H}))`;
  if (urlVideo) v.src = urlVideo; else v.removeAttribute('src');
  const sc = Math.min(1, 1080 / Math.max(W, H));
  cv.width = Math.round(W * sc); cv.height = Math.round(H * sc);
  const ctx = cv.getContext('2d');
  const desenhaAgora = () => {
    const i = idxT(v.currentTime), f = F[i];
    ctx.clearRect(0, 0, cv.width, cv.height);
    const rep = R.reps.find(r => i >= r.a && i <= r.c);
    const verm = new Set();
    if (rep) for (const e of R.erros) if (e.reps.includes(rep.n)) e.seg.forEach(s => verm.add(s));
    desenha(ctx, f, W, H, sc, sc, verm, Math.max(3, cv.width / 160));
    const val = R.serie[i];
    const bd = $('r-badge');
    bd.hidden = !Number.isFinite(val);
    if (Number.isFinite(val)) bd.textContent = `${R.nomeSerie}: ${Math.round(val)}°${rep ? ' · rep ' + rep.n : ''}`;
    marcaGrafico(v.currentTime);
  };
  const loop = () => { desenhaAgora(); if (!v.paused && !v.ended) raf = requestAnimationFrame(loop); };
  v.onplay = () => { cancelAnimationFrame(raf); loop(); };
  v.onseeked = v.onloadeddata = v.onpause = desenhaAgora;

  // repetições
  $('r-reps').innerHTML = R.reps.map(r => {
    const es = R.erros.filter(e => e.reps.includes(r.n));
    const cls = es.some(e => e.sev === 'alto') ? 'mal' : es.some(e => e.sev === 'medio') ? 'meio' : '';
    return `<button class="rep ${cls}" data-t="${r.t}"><b>Rep ${r.n}</b>${Math.round(r.prof)}°</button>`;
  }).join('');
  $('r-reps').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { v.pause(); v.currentTime = +b.dataset.t; } };

  // erros
  $('r-erros').innerHTML = R.erros.length ? R.erros.map((e, k) => `<div class="erro ${e.sev}">
    <h3>${esc(e.titulo)}<span class="sev">${SEV[e.sev]}</span></h3>
    <dl><dd>${esc(e.detalhe)}</dd>
    ${e.musculo ? `<dt>O que isso muda nos músculos</dt><dd>${esc(e.musculo)}</dd>` : ''}
    <dt>Risco</dt><dd>${esc(e.risco)}</dd>
    <dt>Como corrigir</dt><dd class="fix">${esc(e.correcao)}</dd></dl>
    ${e.t != null ? `<button class="link ver" data-t="${e.t}">Ver no vídeo (rep ${e.reps.slice(0, 6).join(', ')})</button>` : ''}
  </div>`).join('') : (R.reps.length ? '<p>Nenhum erro importante nas medições. Veja abaixo o diagnóstico da IA.</p>' : '');
  $('r-erros').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { v.pause(); v.currentTime = +b.dataset.t; $('r-palco').scrollIntoView({ behavior: 'smooth' }); } };
  $('r-notas').innerHTML = R.notas.map(n => `<p>${esc(n)}</p>`).join('');
  $('r-musc').innerHTML = R.musculos.map(m => `<div class="mrow"><span>${esc(m.nome)}</span><div class="barra"><i style="width:${m.pct}%"></i></div><b>${m.pct}%</b></div>`).join('');
  $('r-ok').innerHTML = R.acertos.length ? R.acertos.map(a => `<li>${esc(a)}</li>`).join('') : '<li>Corrija os pontos acima e grave de novo para ver sua evolução.</li>';

  tela('res');
  new ResizeObserver(desenhaGrafico).observe($('r-graf'));
  desenhaGrafico();
  if (urlVideo) await preparaVideo(v);
  if (!urlVideo) { } else if (R.reps[0]) await busca(v, R.reps[0].t); else desenhaAgora();

  salvaHist();
  await capturaMomentos();
  diagnosticoIA();
}

function desenhaGrafico() {
  const svg = $('r-graf'), w = svg.clientWidth || 300, h = 120, s = R.serie;
  const val = s.filter(Number.isFinite); if (!val.length) { svg.innerHTML = ''; return; }
  const lo = Math.min(...val) - 5, hi = Math.max(...val) + 5, T = durF() || 1;
  const X = i => F[i].t / T * w, Y = x => h - 16 - (x - lo) / (hi - lo) * (h - 30);
  let d = '', pen = false;
  s.forEach((x, i) => { if (Number.isFinite(x)) { d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x).toFixed(1); pen = true; } else pen = false; });
  const pts = R.reps.map(r => { const ruim = R.erros.some(e => e.reps.includes(r.n) && e.sev !== 'baixo'); return `<circle cx="${X(r.b)}" cy="${Y(s[r.b])}" r="5" fill="${ruim ? 'var(--red)' : 'var(--ok)'}"/>`; }).join('');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = `<text x="0" y="12" font-size="13" fill="var(--mut)">${esc(R.nomeSerie)} ao longo do vídeo</text><path d="${d}" fill="none" stroke="var(--blue)" stroke-width="2.5"/>${pts}<line id="g-cur" x1="0" x2="0" y1="18" y2="${h}" stroke="var(--ink)" stroke-width="1.5" opacity=".5"/>`;
}
function marcaGrafico(t) { const l = document.getElementById('g-cur'); if (!l) return; const w = $('r-graf').clientWidth || 300, x = t / (durF() || 1) * w; l.setAttribute('x1', x); l.setAttribute('x2', x); }

// imagens dos momentos-chave, com o esqueleto, para mostrar e mandar à IA
async function capturaMomentos() {
  momentos = [];
  if (!urlVideo) { $('r-mom-b').hidden = true; return; }
  const lista = [];
  for (const e of R.erros) if (e.i != null && !lista.some(m => m.i === e.i) && lista.length < 3) lista.push({ i: e.i, leg: `Rep ${F[e.i] ? e.reps[0] : ''}: ${e.titulo}`, seg: e.seg });
  for (const r of R.reps) { if (lista.length >= 4) break; if (!lista.some(m => m.i === r.b)) lista.push({ i: r.b, leg: `Rep ${r.n}: fundo do movimento`, seg: [] }); }
  if (!lista.length) { const i = F.findIndex(f => f.p); if (i >= 0) lista.push({ i, leg: 'Posição detectada', seg: [] }); }
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = urlVideo;
  await preparaVideo(v);
  const sc = Math.min(1, 768 / Math.max(W, H));
  const c = document.createElement('canvas'); c.width = Math.round(W * sc); c.height = Math.round(H * sc);
  const ctx = c.getContext('2d');
  for (const m of lista) {
    await busca(v, F[m.i].t);
    ctx.drawImage(v, 0, 0, c.width, c.height);
    desenha(ctx, F[m.i], W, H, sc, sc, new Set(m.seg), 3);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82));
    if (blob) momentos.push({ ...m, t: F[m.i].t, blob, url: URL.createObjectURL(blob) });
  }
  $('r-mom').innerHTML = momentos.map(m => `<figure><img src="${m.url}" alt="${esc(m.leg)}"><figcaption>${esc(m.leg)} · ${m.t.toFixed(1).replace('.', ',')} s</figcaption></figure>`).join('');
  $('r-mom-b').hidden = !momentos.length;
}

// ---------- diagnóstico com IA (Claude)
const usaSample = (async () => { try { sample = await window.claude?.use?.('sample'); } catch (e) { sample = null; } return sample; })();

function dadosParaIA() {
  const E = EXERCICIOS[ex];
  const r1 = x => Number.isFinite(x) ? Math.round(x * 100) / 100 : null;
  return {
    exercicio: E.nome, camera: E.vistas[vista].nome, duracao_s: r1(durF()), quadros_com_corpo_pct: Math.round(R.cobertura * 100),
    repeticoes: R.reps.map(r => { const o = {}; for (const [k, x] of Object.entries(r)) if (!['a', 'b', 'c'].includes(k)) o[k] = typeof x === 'number' ? r1(x) : x; return o; }),
    legenda_campos: {
      prof: R.nomeSerie + ' no ponto extremo da repetição (graus)', desc: 'segundos da descida', sub: 'segundos da subida', topo: 'ângulo no topo',
      abre: 'abertura do cotovelo em relação ao tronco (0=colado, 90=em T)', sag: 'quadril abaixo da linha ombro-pé (fração do comprimento do corpo; +=lombar afundando)', pike: 'menor desvio do quadril (negativo=quadril alto)',
      mao: 'mão à frente do ombro (em comprimentos de braço)', cab: 'cabeça (negativo=caindo)', tronco: 'inclinação do tronco em relação à vertical', canela: 'inclinação da canela', calc: 'elevação do calcanhar (fração do pé)',
      valgo: 'distância entre joelhos/tornozelos no fundo comparada ao topo (<0,85 = joelhos entrando)', pescoco: 'flexão extra do pescoço no topo (graus)', pe: 'elevação dos pés', joelho: 'ângulo do joelho'
    },
    alertas_automaticos: R.erros.map(e => ({ titulo: e.titulo, gravidade: e.sev, detalhe: e.detalhe, repeticoes: e.reps })),
    acertos_automaticos: R.acertos, observacoes: R.notas, estimativa_musculos_pct: R.musculos,
    imagens: momentos.map((m, k) => `Imagem ${k + 1}: ${m.leg} (${m.t.toFixed(1)} s)`)
  };
}

function promptIA(busca) {
  return `Você é um personal trainer e fisioterapeuta esportivo experiente, especialista em biomecânica. Um aluno gravou um vídeo fazendo ${EXERCICIOS[ex].nome.toLowerCase()} e o app Neurofit detectou os pontos do corpo (MediaPipe Pose) e fez medições automáticas.

Você recebe: (1) as medições por repetição e os alertas automáticos, em JSON abaixo; (2) imagens de momentos-chave com o esqueleto desenhado (linhas vermelhas = região do alerta). As medições podem errar alguns graus ou falhar se partes do corpo estiverem escondidas ou a câmera estiver torta: use as imagens para confirmar ou corrigir cada alerta, e diga quando um alerta parece ser erro de medição.
${busca ? '\nPesquise na web fontes confiáveis (ACE, NSCA, ACSM, artigos científicos, fisioterapeutas reconhecidos) sobre a técnica correta deste exercício e os erros encontrados, e use-as para embasar o diagnóstico.\n' : ''}
Escreva em português do Brasil, falando direto com o aluno ("você"), com frases curtas e simples. Seja específico: cite repetições e números. Não invente medidas que não estão nos dados. Explique quais músculos ele está usando mais do que deveria (por exemplo: "o exercício é para peito, mas você está usando muito o ombro") e o que pode lesionar.

DADOS:
${JSON.stringify(dadosParaIA())}

Responda SOMENTE com um JSON válido neste formato:
{"nota": número de 0 a 10,
 "resumo": "2 a 3 frases com o diagnóstico geral",
 "foco_muscular": "frase dizendo qual músculo deveria trabalhar, qual está trabalhando mais e por quê",
 "erros": [{"titulo": "", "gravidade": "alta|média|baixa", "o_que_acontece": "", "musculos": "", "risco_de_lesao": "", "como_corrigir": "", "dica_mental": "uma frase curta para pensar durante o movimento"}],
 "medicoes_duvidosas": ["alertas automáticos que parecem erro de medição, e por quê"],
 "acertos": [""],
 "exercicio_corretivo": {"nome": "", "como_fazer": ""},
 "dica_proxima_gravacao": "",
 "fontes": [{"titulo": "", "url": "https://..."}]}`;
}

async function diagnosticoIA() {
  const box = $('ia');
  iaRes = null;
  if (!R.reps.length) { box.innerHTML = '<p>Sem repetições detectadas, a IA não tem o que avaliar. Siga as instruções de gravação e tente de novo.</p>'; return; }
  box.innerHTML = '<p class="status"><span class="spin"></span>Conectando à IA…</p>';
  await usaSample;
  if (!sample) { box.innerHTML = '<p>O diagnóstico escrito pela IA online entra na próxima etapa. Por enquanto, confira abaixo as medições e os erros encontrados na leitura do seu corpo.</p>'; return; }
  box.innerHTML = '<p class="status"><span class="spin"></span>A IA está assistindo aos momentos-chave e pesquisando a técnica correta. Leva de 20 a 60 segundos.</p>';
  let lim = {};
  try { lim = await sample.limits(); } catch (e) { }
  const imgs = lim.images ? momentos.map(m => m.blob) : [];
  const base = { modelTier: 'complex' };
  if (imgs.length) base.images = imgs;
  let res = null, ultimoErro = null;
  for (const web of lim.webSearch ? [true, false] : [false]) {
    try { res = await sample.json(promptIA(web), web ? { ...base, webSearch: true } : base); break; }
    catch (e) { ultimoErro = e; if (e?.code === 'not_granted' || e?.code === 'rate_limited') break; }
  }
  if (!res) {
    const msg = ultimoErro?.code === 'not_granted' ? 'Você não autorizou o uso da IA. As medições abaixo continuam valendo.'
      : ultimoErro?.code === 'rate_limited' ? 'Limite de uso da IA atingido por agora. Tente de novo em alguns minutos.'
      : 'Não consegui o diagnóstico da IA agora.';
    box.innerHTML = `<p>${esc(msg)}</p><button class="sec" id="ia-de-novo">Tentar de novo</button>`;
    $('ia-de-novo').onclick = diagnosticoIA;
    return;
  }
  iaRes = res;
  mostraIA(res);
  salvaHist(res.nota);
}

function mostraIA(d) {
  const G = { 'alta': 'alto', 'média': 'medio', 'media': 'medio', 'baixa': 'baixo' };
  const lista = a => Array.isArray(a) ? a : [];
  const fontes = lista(d.fontes).filter(f => /^https:\/\//.test(f?.url || ''));
  $('ia').innerHTML = `
    <div class="titulo"><h3>Nota da IA: ${esc(d.nota ?? '–')}/10</h3></div>
    <p>${esc(d.resumo)}</p>
    ${d.foco_muscular ? `<p class="por"><b>Músculos:</b> ${esc(d.foco_muscular)}</p>` : ''}
    ${lista(d.erros).map(e => `<div class="erro ${G[(e.gravidade || '').toLowerCase()] || 'medio'}">
      <h3>${esc(e.titulo)}<span class="sev">${esc(e.gravidade || '')}</span></h3>
      <dl><dd>${esc(e.o_que_acontece)}</dd>
      ${e.musculos ? `<dt>Músculos</dt><dd>${esc(e.musculos)}</dd>` : ''}
      ${e.risco_de_lesao ? `<dt>Risco de lesão</dt><dd>${esc(e.risco_de_lesao)}</dd>` : ''}
      <dt>Como corrigir</dt><dd class="fix">${esc(e.como_corrigir)}${e.dica_mental ? `<br><b>Pense:</b> ${esc(e.dica_mental)}` : ''}</dd></dl></div>`).join('')}
    ${lista(d.medicoes_duvidosas).length ? `<p style="color:var(--mut);font-size:15px"><b>Medições que a IA considerou duvidosas:</b> ${lista(d.medicoes_duvidosas).map(esc).join(' · ')}</p>` : ''}
    ${d.exercicio_corretivo?.nome ? `<p><b>Exercício corretivo: ${esc(d.exercicio_corretivo.nome)}.</b> ${esc(d.exercicio_corretivo.como_fazer)}</p>` : ''}
    ${d.dica_proxima_gravacao ? `<p style="color:var(--mut);font-size:15px"><b>Na próxima gravação:</b> ${esc(d.dica_proxima_gravacao)}</p>` : ''}
    ${fontes.length ? `<div class="fontes"><b>Fontes pesquisadas</b><ul>${fontes.map(f => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.titulo || f.url)}</a></li>`).join('')}</ul></div>` : ''}
    <div class="chat"><label for="perg"><b>Pergunte à IA sobre sua execução</b></label>
    <textarea id="perg" rows="2" placeholder="Ex.: que exercício faço para fortalecer o que está fraco?"></textarea>
    <button class="pri" id="perg-ok">Perguntar</button><div id="perg-resp"></div></div>`;
  $('perg-ok').onclick = pergunta;
}

async function pergunta() {
  const q = $('perg').value.trim(); if (!q || !sample) return;
  const out = $('perg-resp'), b = $('perg-ok');
  b.disabled = true;
  const div = document.createElement('div'); div.className = 'resp'; div.textContent = 'Pensando…'; out.prepend(div);
  try {
    const r = await sample(`Você é o personal trainer e fisioterapeuta do app Neurofit. Responda em português do Brasil, curto e prático, à pergunta do aluno sobre a execução analisada.\n\nMedições: ${JSON.stringify(dadosParaIA())}\n\nSeu diagnóstico anterior: ${JSON.stringify(iaRes)}\n\nPergunta: ${q}`,
      { cache: false, onText: ({ text }) => { div.textContent = text; } });
    div.textContent = q + '\n\n' + r.text;
    $('perg').value = '';
  } catch (e) { div.textContent = e?.code === 'rate_limited' ? 'Limite de uso atingido, tente mais tarde.' : 'Não consegui responder agora.'; }
  b.disabled = false;
}

// ---------- câmera ao vivo
let stream = null, frente = false, gravando = false, rec = null, pedacos = [], t0 = 0, vivoRaf = 0, ultTs = 0, contagem = null, nFrames = 0;
const PARTES = [['cabeça', [0]], ['ombros', [11, 12]], ['mãos', [15, 16]], ['quadril', [23, 24]], ['joelhos', [25, 26]], ['pés', [27, 28]]];
function faltando(r) {
  const lm = r.landmarks?.[0];
  if (!lm) return ['corpo'];
  const ve = i => lm[i].visibility > .5 && lm[i].x > .01 && lm[i].x < .99 && lm[i].y > .01 && lm[i].y < .99;
  // de lado basta um dos lados aparecer
  return PARTES.filter(([, ids]) => !ids.some(ve)).map(([n]) => n);
}
function camErro(msg) { $('cam-erro').hidden = false; $('cam-erro-txt').textContent = msg; tela('gravar'); }
async function abreCamera() {
  $('cam-erro').hidden = true;
  if (!navigator.mediaDevices?.getUserMedia) return camErro('Este navegador não deixa o app usar a câmera. Use o botão abaixo para gravar com o app de câmera do celular.');
  tela('cam');
  $('c-nome').textContent = { flexao: 'Cotovelo', agachamento: 'Joelho', abdominal: 'Tronco' }[ex];
  $('c-reps').textContent = '0'; $('c-ang').textContent = '–';
  $('c-gravar').disabled = true; $('c-parar').disabled = true;
  $('c-badge').hidden = false; $('c-badge').textContent = 'Abrindo a câmera…';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: frente ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
  } catch (e) {
    return camErro(e?.name === 'NotAllowedError' ? 'Você não permitiu o uso da câmera. Libere a câmera para este site nas configurações do navegador, ou grave com o app de câmera.' : 'Não consegui abrir a câmera aqui. Grave com o app de câmera do celular pelo botão abaixo.');
  }
  const v = $('c-vid');
  v.srcObject = stream;
  try { await v.play(); } catch (e) { }
  if (!v.videoWidth) await espera(v, 'loadeddata', 5000);
  W = v.videoWidth; H = v.videoHeight;
  $('c-palco').classList.toggle('espelho', frente);
  $('c-palco').style.aspectRatio = W + ' / ' + H;
  $('c-palco').style.maxWidth = `min(100%, calc(62vh * ${W / H}))`;
  const cv = $('c-cv'); cv.width = W; cv.height = H;
  $('c-badge').textContent = 'Carregando a IA de visão…';
  try { await carregaModelo(); } catch (e) { return camErro('Não consegui carregar a IA de visão: ' + (e?.message || e)); }
  $('c-badge').hidden = true;
  $('c-gravar').disabled = false;
  cancelAnimationFrame(vivoRaf);
  vivo();
}
function vivo() {
  const v = $('c-vid'), cv = $('c-cv'), ctx = cv.getContext('2d');
  if (!stream) return;
  if (v.readyState >= 2) {
    const agora = performance.now();
    const ts = Math.max(ultTs + 1, Math.round(agora)); ultTs = ts;
    let r = null;
    try { r = modelo.detectForVideo(v, ts); } catch (e) { }
    if (r) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      const f = quadro(0, r);
      desenha(ctx, f, W, H, 1, 1, new Set(), Math.max(4, W / 150));
      const falta = faltando(r);
      const st = $('c-st');
      st.querySelector('.dot').className = 'dot ' + (falta.length ? 'err' : 'ok');
      $('c-st-txt').textContent = !r.landmarks?.length ? 'Não estou vendo ninguém. Afaste o celular e deixe o corpo inteiro no quadro.'
        : falta.length ? 'Não estou vendo: ' + falta.join(', ') + '. Afaste o celular ou ajuste o ângulo.'
        : gravando ? 'Gravando. Faça as repetições no seu ritmo.' : 'Corpo inteiro visível. Pode começar.';
      if (gravando) {
        f.t = (agora - t0) / 1000;
        F.push(f);
        $('c-tempo').textContent = Math.floor(f.t / 60) + ':' + String(Math.floor(f.t % 60)).padStart(2, '0');
        if (++nFrames % 12 === 0 && F.length > 10) {
          try { const a = analisa(ex, vista, F); $('c-reps').textContent = a.reps.length; } catch (e) { }
        }
        if (f.t > MAXSEG) paraGravacao();
      }
      if (f.p) {
        try { const a = analisa(ex, vista, [f]); const x = a.serie[0]; $('c-ang').textContent = Number.isFinite(x) ? Math.round(x) + '°' : '–'; } catch (e) { }
      }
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
  $('c-gravar').disabled = true;
  let n = 5; const c = $('c-conta'); c.hidden = false; c.textContent = n;
  contagem = setInterval(() => {
    n--;
    if (n > 0) { c.textContent = n; return; }
    clearInterval(contagem); c.hidden = true;
    F = []; nFrames = 0; pedacos = [];
    const tipos = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mime = window.MediaRecorder ? tipos.find(t => MediaRecorder.isTypeSupported?.(t)) : null;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 2500000 } : undefined);
      rec.ondataavailable = e => { if (e.data.size) pedacos.push(e.data); };
      rec.start(500);
    } catch (e) { rec = null; }
    t0 = performance.now(); gravando = true;
    $('c-rec').hidden = false; $('c-parar').disabled = false;
  }, 1000);
}
async function paraGravacao() {
  if (!gravando) return;
  gravando = false; $('c-parar').disabled = true; $('c-rec').hidden = true;
  const tipo = rec?.mimeType || 'video/webm';
  if (rec && rec.state !== 'inactive') await new Promise(r => { rec.onstop = r; rec.stop(); });
  fechaCamera();
  if (F.filter(f => f.p).length < 10) { camErro('Quase não vi seu corpo durante a gravação. Confira a distância e a luz e tente de novo.'); return; }
  if (urlVideo) URL.revokeObjectURL(urlVideo);
  urlVideo = pedacos.length ? URL.createObjectURL(new Blob(pedacos, { type: tipo })) : null;
  tela('proc'); $('p-txt').textContent = 'Calculando ângulos e repetições…';
  R = analisa(ex, vista, F);
  await mostraResultado();
}
$('b-cam').addEventListener('click', abreCamera);
$('c-gravar').addEventListener('click', comecaGravacao);
$('c-parar').addEventListener('click', paraGravacao);
$('c-voltar').addEventListener('click', () => { fechaCamera(); mostraGravar(); });
$('c-trocar').addEventListener('click', () => { if (gravando) return; fechaCamera(); frente = !frente; abreCamera(); });

// ---------- histórico local
const HK = 'neurofit-hist';
function lerHist() { try { return JSON.parse(localStorage.getItem(HK)) || []; } catch (e) { return []; } }
let histId = null;
function salvaHist(notaIA) {
  try {
    const h = lerHist();
    const reg = { id: histId || Date.now(), quando: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), ex: EXERCICIOS[ex].nome, vista: EXERCICIOS[ex].vistas[vista].nome, reps: R.reps.length, nota: notaIA ?? R.nota, erro: R.erros[0]?.titulo || 'sem erros importantes' };
    if (notaIA == null) histId = reg.id;
    const k = h.findIndex(x => x.id === reg.id);
    if (k >= 0) h[k] = { ...h[k], nota: reg.nota }; else h.unshift(reg);
    localStorage.setItem(HK, JSON.stringify(h.slice(0, 30)));
    if (notaIA != null) histId = null;
  } catch (e) { }
}
function mostraHist() {
  const h = lerHist();
  $('hist').hidden = !h.length;
  $('hlist').innerHTML = h.slice(0, 8).map(x => `<div class="hrow"><div><b>${esc(x.ex)}</b> · ${esc(x.reps)} reps<br><span>${esc(x.erro)}</span></div><div style="text-align:end"><b>${esc(x.nota ?? '–')}/10</b><br><span>${esc(x.quando)}</span></div></div>`).join('');
}
mostraHist();
}

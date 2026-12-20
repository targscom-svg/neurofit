// Neurofit: boneco de músculos (frente e costas) e animação da execução correta.

// Cada músculo: lista de [vista, caminho SVG do lado esquerdo da figura].
// O lado direito é espelhado em torno de x = 60.
const M = {
  pescoco: [['f', 'M55 35 L46 45 L56 44 Z'], ['c', 'M60 33 L45 46 L60 60 Z']],
  ombro: [['f', 'M45 44 C35 42 28 50 29 62 L37 62 C38 54 41 48 47 46 Z'], ['c', 'M45 46 C35 44 28 51 29 62 L37 62 C38 55 41 50 46 48 Z']],
  peito: [['f', 'M59 46 L47 46 C41 50 39 59 41 66 C47 70 55 69 59 66 Z']],
  triceps: [['c', 'M29 64 C27 74 27 84 30 92 L37 92 C39 84 39 72 37 64 Z']],
  biceps: [['f', 'M29 64 C27 74 27 84 30 92 L37 92 C39 84 39 72 37 64 Z']],
  abdomen: [['f', 'M53 70 L59 70 L59 114 L54 111 Z']],
  obliquos: [['f', 'M42 70 C43 84 45 98 50 109 L52 110 L52 71 Z']],
  costas: [['c', 'M46 50 C42 63 44 78 50 88 L58 82 L58 60 Z']],
  lombar: [['c', 'M53 84 L59 84 L59 108 L53 108 Z']],
  flexores: [['f', 'M46 112 L52 112 L57 124 L48 125 Z']],
  quadriceps: [['f', 'M44 126 C40 142 40 160 44 178 L52 180 C55 162 56 143 55 127 Z']],
  adutores: [['f', 'M56 127 C57 140 56 155 54 168 L59 150 L59 128 Z']],
  gluteos: [['c', 'M59 110 C51 108 44 112 44 124 C46 134 55 136 59 131 Z']],
  posterior: [['c', 'M44 138 C42 152 43 166 46 178 L58 178 C58 164 58 150 58 138 Z']],
  panturrilha: [['c', 'M44 188 C40 200 42 214 46 222 L56 222 C58 212 58 198 56 188 Z']],
  canela: [['f', 'M45 188 C43 202 44 218 46 232 L52 232 C54 218 54 202 52 188 Z']],
  antebraco: [['f', 'M29 95 L27 120 L34 120 L38 95 Z'], ['c', 'M29 95 L27 120 L34 120 L38 95 Z']]
};
const NEUTRO = ['biceps', 'costas', 'canela', 'antebraco'];
const espelha = d => `<path d="${d}" transform="translate(120 0) scale(-1 1)"/>`;

function figura(vista, cores) {
  let s = `<g class="pele"><ellipse cx="60" cy="20" rx="11" ry="13"/><rect x="54" y="30" width="12" height="10" rx="3"/>
    <ellipse cx="30" cy="125" rx="4" ry="6"/><ellipse cx="90" cy="125" rx="4" ry="6"/>
    <ellipse cx="49" cy="183" rx="6" ry="5"/><ellipse cx="71" cy="183" rx="6" ry="5"/>
    <ellipse cx="48" cy="240" rx="6" ry="4"/><ellipse cx="72" cy="240" rx="6" ry="4"/></g>`;
  if (vista === 'c') s += `<g class="pele"><path d="M45 224 L47 236 L52 236 L55 224 Z"/>${espelha('M45 224 L47 236 L52 236 L55 224 Z')}</g>`;
  for (const [id, partes] of Object.entries(M)) for (const [v, d] of partes) {
    if (v !== vista) continue;
    const c = cores[id] || 'var(--m0)';
    const meio = id === 'abdomen' || id === 'lombar' || id === 'pescoco' && vista === 'c';
    s += `<g data-m="${id}" style="fill:${c}"><path d="${d}"/>${espelha(d)}</g>`;
    if (meio) { /* forma central já espelhada no mesmo lugar */ }
  }
  if (vista === 'f') s += '<g class="linhas"><path d="M53 80 H67 M53 90 H67 M53 100 H67"/></g>';
  return s;
}

// Cor de cada músculo: alvo em verde, sobrecarga em vermelho; intensidade pelo uso.
export function corpoSVG(musculos) {
  const cores = {};
  const max = Math.max(...musculos.map(m => m.pct), 1);
  for (const m of musculos) {
    const a = .35 + .65 * (m.pct / max);
    cores[m.id] = m.estado === 'demais' ? `rgba(239,68,68,${a})` : m.alvo ? `rgba(22,179,100,${a})` : m.pct > 0 ? `rgba(245,166,35,${a * .9})` : '';
  }
  const leg = (v, t) => `<text x="60" y="258" text-anchor="middle">${t}</text>`;
  return `<svg viewBox="0 0 240 262" class="corpo" role="img" aria-label="Boneco de músculos com os músculos usados destacados">
    <g>${figura('f', cores)}${leg('f', 'Frente')}</g>
    <g transform="translate(120 0)">${figura('c', cores)}${leg('c', 'Costas')}</g></svg>`;
}

// ------------------------------------------------------------ Animação
// Modelo 2D de lado, em metros: y para cima, pessoa olhando para +x.
// Cada exercício gera as articulações num instante (fase 0 = descanso, 1 = pico).
const L = { canela: .42, coxa: .42, tronco: .52, braco: .3, antebraco: .28, cab: .11 };
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const soma = (a, b) => [a[0] + b[0], a[1] + b[1]], esc = (a, k) => [a[0] * k, a[1] * k], dif = (a, b) => [a[0] - b[0], a[1] - b[1]];
const comp = a => Math.hypot(a[0], a[1]);
const unit = a => esc(a, 1 / (comp(a) || 1));
const angEm = (a, b, c) => { const u = dif(a, b), v = dif(c, b); return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / ((comp(u) * comp(v)) || 1)))) * 180 / Math.PI; };
function ik(S, W, l1, l2, atras) { // cotovelo/joelho entre S e W, dobrando para o lado "atras" (vetor)
  const d = Math.min(comp(dif(W, S)), l1 + l2 - 1e-6), u = unit(dif(W, S));
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s = Math.sqrt(Math.max(0, 1 - c * c));
  let n = [-u[1], u[0]]; if (n[0] * atras[0] + n[1] * atras[1] < 0) n = esc(n, -1);
  return soma(S, soma(esc(u, l1 * c), esc(n, l1 * s)));
}
const cotoveloParaDist = e => Math.sqrt(L.braco ** 2 + L.antebraco ** 2 - 2 * L.braco * L.antebraco * Math.cos(e * Math.PI / 180));
// Flexão: corpo apoiado nos pés; a mão fica no chão à distância que o cotovelo permite.
function montaFlexao(A, dirs, cot, maoSinal = 1) {
  let K = soma(A, esc(dirs.canela, L.canela)), H = soma(K, esc(dirs.coxa, L.coxa)), S = soma(H, esc(dirs.tronco, L.tronco));
  let C = soma(S, esc(dirs.cab, L.cab + .06));
  const d = cotoveloParaDist(cot), alvo = Math.min(S[1], d * .97);
  if (S[1] > d * .97 || S[1] < .1) { // ajusta a inclinação do corpo para a mão alcançar o chão
    const r = dif(S, A), R = comp(r), fi = Math.atan2(r[1], r[0]);
    const nf = Math.asin(Math.max(-1, Math.min(1, (Math.max(.1, alvo) - A[1]) / R))), g = nf - fi;
    [K, H, S, C] = [K, H, S, C].map(P => soma(A, rot(dif(P, A), g)));
  }
  const W = [S[0] + maoSinal * Math.sqrt(Math.max(0, d * d - S[1] * S[1])), 0];
  const E = ik(S, W, L.braco, L.antebraco, [-1, .3]);
  return { A, K, H, S, E, W, C, pe: soma(A, [-.06, -.05]) };
}
function montaEmPe(A, dirs, cot) { // agachamento e rosca: dos pés para cima
  const K = soma(A, esc(dirs.canela, L.canela)), H = soma(K, esc(dirs.coxa, L.coxa)), S = soma(H, esc(dirs.tronco, L.tronco));
  const E = soma(S, esc(dirs.braco, L.braco));
  const W = cot != null ? soma(E, esc(rot(dirs.braco, (180 - cot) * Math.PI / 180), L.antebraco)) : soma(E, esc(dirs.ante, L.antebraco));
  return { A, K, H, S, E, W, C: soma(S, esc(dirs.cab, L.cab + .06)), pe: soma(A, [.2, -.08]) };
}
function montaDeitado(H, dirs) { // abdominal: do quadril para os dois lados
  const S = soma(H, esc(dirs.tronco, L.tronco)), K = soma(H, esc(dirs.coxa, L.coxa)), A = soma(K, esc(dirs.canela, L.canela));
  const E = soma(S, esc(dirs.braco, L.braco)), W = soma(E, esc(dirs.ante, L.antebraco));
  return { A, K, H, S, E, W, C: soma(S, esc(dirs.cab, .16)), pe: soma(A, [.16, -.06]) };
}
const pol = (graus, k = 1) => [Math.cos(graus * Math.PI / 180) * k, Math.sin(graus * Math.PI / 180) * k];

const POSE = {
  flexao(ph) { // cotovelo 170° -> 85°, corpo reto, mãos sob os ombros
    const cot = 170 - 85 * ph, d = cotoveloParaDist(cot), A = [0, .05], R = L.canela + L.coxa + L.tronco;
    const th = Math.asin((d * .97 - A[1]) / R), u = [Math.cos(th), Math.sin(th)];
    return montaFlexao(A, { canela: u, coxa: u, tronco: u, cab: u }, cot);
  },
  agachamento(ph) { // joelho 178° -> 85°, tronco acompanha a canela
    const A = [0, .08], k = (178 - 93 * ph) * Math.PI / 180, s = (Math.PI - k) * .42;
    const K = soma(A, [L.canela * Math.sin(s), L.canela * Math.cos(s)]);
    const u = esc(dif(A, K), 1 / L.canela);
    let v = rot(u, k); if (v[0] > 0) v = rot(u, -k);
    const H = soma(K, esc(v, L.coxa));
    const lean = s * 1.05 + .05, S = soma(H, [L.tronco * Math.sin(lean), L.tronco * Math.cos(lean)]);
    const E = soma(S, esc(unit([.95, -.3 + .3 * ph]), L.braco)), W = soma(E, esc(pol(-3 * ph), L.antebraco));
    return { A, K, H, S, E, W, C: soma(S, [Math.sin(lean) * (L.cab + .06), Math.cos(lean) * (L.cab + .06)]), pe: [.2, 0] };
  },
  abdominal(ph) { // tronco 0° -> 32°, joelhos a 90°, pés no chão, braços cruzados no peito
    const a = 180 - 32 * ph;
    return montaDeitado([0, .1], { tronco: pol(a), coxa: pol(52), canela: pol(-60), braco: pol(a - 160), ante: pol(a - 20), cab: pol(a - 14 * ph) });
  },
  rosca(ph) { // cotovelo 165° -> 45°, cotovelo parado ao lado do corpo
    return montaEmPe([0, .08], { canela: pol(88), coxa: pol(92), tronco: pol(90), braco: pol(-86), cab: pol(88) }, 165 - 120 * ph);
  }
};

// Ângulo mostrado em cada exercício.
const ANGULO = {
  flexao: ['Cotovelo', P => angEm(P.S, P.E, P.W)],
  agachamento: ['Joelho', P => angEm(P.H, P.K, P.A)],
  abdominal: ['Tronco', P => Math.atan2(P.S[1] - P.H[1], Math.abs(P.S[0] - P.H[0])) * 180 / Math.PI],
  rosca: ['Cotovelo', P => angEm(P.S, P.E, P.W)]
};

// O que brilha em cada exercício: [músculo, de, até, frações ao longo do segmento, largura, lado]
const BRILHO = {
  flexao: [['peito', 'S', 'H', .05, .3, .08, 'frente'], ['triceps', 'S', 'E', .1, .9, .06, 'cima'], ['ombro', 'S', 'S', 0, 0, .07], ['abdomen', 'S', 'H', .45, .95, .06, 'frente']],
  agachamento: [['quadriceps', 'H', 'K', .1, .9, .09, 'frente'], ['gluteos', 'H', 'H', 0, 0, .1, 'tras'], ['lombar', 'H', 'S', .05, .45, .05, 'tras']],
  abdominal: [['abdomen', 'H', 'S', .1, .8, .07, 'frente'], ['flexores', 'H', 'K', 0, .3, .06, 'frente'], ['pescoco', 'S', 'C', .2, .7, .04]],
  rosca: [['biceps', 'S', 'E', .15, .85, .055, 'frente'], ['antebraco', 'E', 'W', .1, .7, .04, 'frente'], ['ombro', 'S', 'S', 0, 0, .065]]
};

// Onde marcar cada erro no boneco do usuário.
const MARCA = {
  flexao: { quadril: 'H', mao: 'W', cabeca: 'C', prof: 'E', topo: 'E', abre: 'E' },
  agachamento: { prof: 'H', tronco: 'S', calc: 'A', topo: 'K', valgo: 'K', desloca: 'H' },
  abdominal: { pescoco: 'C', pernas: 'K', pes: 'A', amp: 'S', tranco: 'S', giro: 'S' },
  rosca: { cotovelo: 'E', balanco: 'S', pernas: 'K', amp: 'W', topo: 'W', abre: 'E', tranco: 'W', assim: 'W' }
};
const CAIXA = { agachamento: [-.55, 0, .85, 1.55], flexao: [-.15, 0, 1.75, .85], abdominal: [-.8, 0, .75, .8], rosca: [-.5, 0, .7, 1.75] };
const LADO_BRILHO = { frente: 1, tras: -1, cima: 1 };

function fasePadrao(x) { // 0 = descanso, 1 = pico; ciclo com pausas
  if (x < .1) return 0;
  if (x < .5) return (1 - Math.cos(Math.PI * (x - .1) / .4)) / 2;
  if (x < .6) return 1;
  if (x < .92) return (1 + Math.cos(Math.PI * (x - .6) / .32)) / 2;
  return 0;
}

// Desenha um boneco de músculos de lado.
function boneco(ctx, P, X, k, ex, o) {
  const seg = (a, b, r, cor) => {
    const A = X(a), B = X(b);
    ctx.lineCap = 'round';
    ctx.strokeStyle = o.contorno; ctx.lineWidth = r * 2 * k + 3;
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    ctx.strokeStyle = cor; ctx.lineWidth = r * 2 * k;
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
  };
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  const pl = o.pele, pl2 = o.pele2 || o.pele;
  if (o.tracejado) ctx.setLineDash([6, 5]);
  seg(P.A, P.pe, .028, pl2);
  seg(P.A, P.K, .048, pl2); seg(P.K, P.H, .07, pl);
  seg(P.H, P.S, .095, pl);
  seg(P.S, P.E, .045, pl); seg(P.E, P.W, .033, pl2);
  if (ex === 'rosca') { // halter na mão
    const W = X(P.W), d = unit(dif(P.W, P.E)), n = [-d[1], d[0]];
    const a = X(soma(P.W, esc(n, .09))), b = X(soma(P.W, esc(n, -.09)));
    ctx.strokeStyle = o.contorno; ctx.lineWidth = .025 * k; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    for (const q of [a, b]) { ctx.fillStyle = o.contorno; ctx.beginPath(); ctx.arc(q[0], q[1], .04 * k, 0, 7); ctx.fill(); }
    ctx.fillStyle = pl2; ctx.beginPath(); ctx.arc(W[0], W[1], .03 * k, 0, 7); ctx.fill();
  }
  const C = X(P.C);
  ctx.fillStyle = o.contorno; ctx.beginPath(); ctx.arc(C[0], C[1], L.cab * k * .85 + 1.5, 0, 7); ctx.fill();
  ctx.fillStyle = pl; ctx.beginPath(); ctx.arc(C[0], C[1], L.cab * k * .85, 0, 7); ctx.fill();
  ctx.setLineDash([]);
  if (o.musculos) for (const [id, de, ate, f1, f2, larg, ld] of BRILHO[ex]) {
    const cor = o.demais.includes(id) ? '#ef4444' : o.alvo.includes(id) ? '#16c47f' : '#f5a623';
    ctx.shadowColor = cor; ctx.shadowBlur = 14;
    const a = P[de], b = P[ate];
    if (de === ate) { const Q = X(a); ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(Q[0], Q[1], larg * k, 0, 7); ctx.fill(); }
    else {
      const v = dif(b, a), n = esc([-v[1], v[0]], (LADO_BRILHO[ld] || 0) * .9 / (comp(v) || 1));
      const p1 = soma(soma(a, esc(v, f1)), esc(n, larg)), p2 = soma(soma(a, esc(v, f2)), esc(n, larg));
      const A = X(p1), B = X(p2);
      ctx.strokeStyle = cor; ctx.lineCap = 'round'; ctx.lineWidth = larg * 1.4 * k;
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function etiqueta(ctx, x, y, txt, cor, w, n = 0, topo = 36) {
  ctx.font = '600 13px Outfit, sans-serif';
  const tw = ctx.measureText(txt).width + 16, h = 24;
  // etiquetas empilhadas no alto do quadro, cada uma na sua linha, com um fio até a articulação
  const bx = Math.min(Math.max(6, x - tw / 2), w - tw - 6), by = topo + n * 30;
  ctx.strokeStyle = cor; ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(Math.min(Math.max(x, bx + 10), bx + tw - 10), by + h); ctx.lineTo(x, y - 14); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = cor; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, tw, h, 8) : ctx.rect(bx, by, tw, h); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(txt, bx + 8, by + 16.5);
}
function pilula(ctx, x, y, txt, cor, fundo, dir = 1) {
  ctx.font = '700 12px Outfit, sans-serif';
  const tw = ctx.measureText(txt).width + 16, bx = dir > 0 ? x : x - tw;
  ctx.fillStyle = fundo; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, y, tw, 22, 11) : ctx.rect(bx, y, tw, 22); ctx.fill();
  ctx.fillStyle = cor; ctx.fillText(txt, bx + 8, y + 15);
  return tw;
}
// interpola duas poses
const mistura = (P, Q, u) => { const o = {}; for (const k of Object.keys(P)) o[k] = Array.isArray(P[k]) ? [P[k][0] + (Q[k][0] - P[k][0]) * u, P[k][1] + (Q[k][1] - P[k][1]) * u] : P[k]; o.ph = P.ph + (Q.ph - P.ph) * u; return o; };

// Animação: modos 'certo', 'sobrepor' e 'lado' (correto em cima, você embaixo).
export function criaAnimacao(canvas, ex, opcoes = {}) {
  const ctx = canvas.getContext('2d');
  const alvo = opcoes.alvo || [], demais = opcoes.demais || [], erros = opcoes.erros || [];
  let seq = null, modo = 'certo', vel = 1, tocando = true, u = 0, ult = performance.now(), raf = 0, aoMudar = null;
  const dur = () => seq && modo !== 'certo' ? Math.min(5, Math.max(1.8, seq.dur || 2.5)) : 3.2;
  const quadroUsuario = x => { const f = x * (seq.length - 1), i = Math.floor(f); return mistura(seq[i], seq[Math.min(seq.length - 1, i + 1)], f - i); };
  function desenha() {
    const agora = performance.now();
    if (tocando) { u = (u + (agora - ult) / 1000 * vel / dur()) % 1; aoMudar?.(u); }
    ult = agora;
    const w = canvas.clientWidth || 320, h = canvas.clientHeight || 220, dpr = devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // cores do tema (as variáveis usam light-dark(), então resolvemos pela propriedade color)
    const cor = (v, pad) => { canvas.style.color = `var(${v}, ${pad})`; return getComputedStyle(canvas).color || pad; };
    const pele = cor('--pele', '#64748b'), contorno = cor('--contorno', '#1e293b'), chao = cor('--chao', '#94a3b8'), mut = cor('--mut', '#64748b');
    const cx = CAIXA[ex];
    const vista = (y0, alt) => {
      const k = Math.min(w / (cx[2] - cx[0]), (alt - 44) / (cx[3] - cx[1])) * .9;
      const ox = (w - (cx[2] + cx[0]) * k) / 2, oy = y0 + alt - 14;
      ctx.strokeStyle = chao; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(12, oy + 2); ctx.lineTo(w - 12, oy + 2); ctx.stroke();
      return { k, X: p => [ox + p[0] * k, oy - p[1] * k] };
    };
    const q = seq && modo !== 'certo' ? quadroUsuario(u) : null;
    const certo = POSE[ex](q ? q.ph : fasePadrao(u));
    const [nomeAng, fAng] = ANGULO[ex];
    const marcas = (P, V, topo = 36) => {
      let n = 0;
      for (const e of erros) {
        const j = MARCA[ex]?.[e.chave]; if (!j || !P[j]) continue;
        const [x, y] = V.X(P[j]);
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 14, 0, 7); ctx.stroke();
        etiqueta(ctx, x, y, e.titulo, '#ef4444', w, n++, topo);
      }
    };
    const leitura = (y, P, rot, corT, corF) => pilula(ctx, w - 10, y, `${rot} ${nomeAng.toLowerCase()} ${Math.round(fAng(P))}°`, corT, corF, -1);
    if (modo === 'lado' && q) {
      const V1 = vista(0, h / 2), V2 = vista(h / 2, h / 2);
      pilula(ctx, 10, 8, 'CORRETO', '#fff', '#16a36b');
      leitura(8, certo, '', '#16a36b', 'rgba(22,163,107,.14)');
      boneco(ctx, certo, V1.X, V1.k, ex, { pele, contorno, alvo, demais: [], musculos: true });
      ctx.strokeStyle = chao; ctx.globalAlpha = .5; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
      pilula(ctx, 10, h / 2 + 8, 'VOCÊ', '#fff', '#ef4444');
      leitura(h / 2 + 8, q, '', '#ef4444', 'rgba(239,68,68,.14)');
      boneco(ctx, q, V2.X, V2.k, ex, { pele: '#f87171', pele2: '#fca5a5', contorno: '#7f1d1d', alvo, demais, musculos: false });
      marcas(q, V2, h / 2 + 36);
    } else {
      const V = vista(0, h);
      if (q) {
        // você embaixo (sólido) e o jeito certo por cima, como um "fantasma" verde
        boneco(ctx, q, V.X, V.k, ex, { pele: '#f87171', pele2: '#fca5a5', contorno: '#991b1b', alvo, demais, musculos: false, alpha: .9 });
        boneco(ctx, certo, V.X, V.k, ex, { pele: '#22c55e', pele2: '#4ade80', contorno: '#15803d', alvo, demais: [], musculos: false, alpha: .45 });
        marcas(q, V, 60);
        let x = 10; x += pilula(ctx, x, 8, '● Correto', '#16a36b', 'rgba(22,163,107,.14)') + 6; pilula(ctx, x, 8, '● Você', '#ef4444', 'rgba(239,68,68,.14)');
        ctx.font = '600 12px Outfit, sans-serif'; ctx.fillStyle = mut;
        const t1 = `${nomeAng}: certo ${Math.round(fAng(certo))}° · você ${Math.round(fAng(q))}°`;
        ctx.fillText(t1, 12, 48);
      } else {
        boneco(ctx, certo, V.X, V.k, ex, { pele, contorno, alvo, demais: [], musculos: true });
        leitura(8, certo, '', '#16a36b', 'rgba(22,163,107,.14)');
      }
    }
    raf = requestAnimationFrame(desenha);
  }
  desenha();
  return {
    usuario(s) { seq = s; },
    modo(m) { modo = m; u = 0; },
    velocidade(v) { vel = v; },
    tocar(t) { tocando = t; ult = performance.now(); },
    get tocando() { return tocando; },
    posicao(x) { u = Math.max(0, Math.min(.999, x)); },
    aoMudar(fn) { aoMudar = fn; },
    para() { cancelAnimationFrame(raf); }
  };
}

// Converte uma repetição do usuário (vídeo de lado, quadros já limpos) para o
// boneco: pega a DIREÇÃO de cada parte do corpo no vídeo e monta o boneco com
// os comprimentos padrão. Assim ele não estica, não treme e não troca de lado.
const MEIO = { S: [11, 12], E: [13, 14], W: [15, 16], H: [23, 24], K: [25, 26], A: [27, 28], Ear: [7, 8], F: [31, 32] };
export function repDoUsuario(ex, F, rep, serie) {
  if (!rep) return null;
  const pt = (f, k) => { const [a, b] = MEIO[k]; return [(f.p[a][0] + f.p[b][0]) / 2, -(f.p[a][1] + f.p[b][1]) / 2]; };
  const fb = F[rep.b]; if (!fb?.p) return null;
  // para que lado a pessoa está virada (o boneco olha para +x)
  let vira = 1;
  if (ex === 'flexao') vira = Math.sign(pt(fb, 'S')[0] - pt(fb, 'A')[0]) || 1;
  if (ex === 'abdominal') vira = Math.sign(pt(fb, 'K')[0] - pt(fb, 'H')[0]) || 1;
  if (ex === 'agachamento') vira = Math.sign(pt(fb, 'K')[0] - pt(fb, 'A')[0]) || Math.sign(pt(fb, 'F')[0] - pt(fb, 'A')[0]) || 1;
  if (ex === 'rosca') vira = Math.sign(pt(fb, 'W')[0] - pt(fb, 'E')[0]) || Math.sign(pt(fb, 'F')[0] - pt(fb, 'A')[0]) || 1;
  const dir = (f, a, b) => { const d = unit(dif(pt(f, b), pt(f, a))); return [d[0] * vira, d[1]]; };
  // correção da inclinação da câmera, medida no primeiro quadro (posição de descanso)
  const f0 = F[rep.a]?.p ? F[rep.a] : fb;
  let giro = 0;
  if (ex === 'agachamento' || ex === 'rosca') { const d = dir(f0, 'A', 'S'); giro = Math.atan2(d[0], d[1]); }
  if (ex === 'abdominal') { const d = dir(f0, 'H', 'S'); giro = -Math.atan2(d[1], -d[0]); }
  giro = Math.max(-.25, Math.min(.25, giro));
  const D = (f, a, b) => rot(dir(f, a, b), giro);
  const s0 = serie[rep.a], s1 = serie[rep.b], out = [];
  for (let i = rep.a; i <= rep.c; i++) {
    const f = F[i]; if (!f?.p || !Number.isFinite(serie[i])) continue;
    let P;
    if (ex === 'flexao') {
      const hx = (pt(f, 'W')[0] - pt(f, 'S')[0]) * vira / (comp(dif(pt(f, 'S'), pt(f, 'E'))) || 1);
      P = montaFlexao([0, .05], { canela: D(f, 'A', 'K'), coxa: D(f, 'K', 'H'), tronco: D(f, 'H', 'S'), cab: D(f, 'S', 'Ear') }, serie[i], hx < -.3 ? -1 : 1);
    } else if (ex === 'abdominal') {
      P = montaDeitado([0, .1], { tronco: D(f, 'H', 'S'), coxa: D(f, 'H', 'K'), canela: D(f, 'K', 'A'), braco: D(f, 'S', 'E'), ante: D(f, 'E', 'W'), cab: D(f, 'S', 'Ear') });
    } else {
      P = montaEmPe([0, .08], { canela: D(f, 'A', 'K'), coxa: D(f, 'K', 'H'), tronco: D(f, 'H', 'S'), braco: D(f, 'S', 'E'), ante: D(f, 'E', 'W'), cab: D(f, 'S', 'Ear') }, ex === 'rosca' ? serie[i] : null);
    }
    P.ph = s1 !== s0 ? Math.max(0, Math.min(1, (serie[i] - s0) / (s1 - s0))) : 0;
    out.push(P);
  }
  out.dur = F[rep.c].t - F[rep.a].t;
  return out.length > 2 ? out : null;
}

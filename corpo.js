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
// Modelo 2D de lado, em metros: y para cima. Cada exercício gera as
// articulações num instante (fase 0 = topo, 1 = fundo).
const L = { canela: .42, coxa: .42, tronco: .52, braco: .3, antebraco: .28, cab: .11 };
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const soma = (a, b) => [a[0] + b[0], a[1] + b[1]], esc = (a, k) => [a[0] * k, a[1] * k], dif = (a, b) => [a[0] - b[0], a[1] - b[1]];
const comp = a => Math.hypot(a[0], a[1]);
function ik(S, W, l1, l2, atras) { // cotovelo/joelho entre S e W, dobrando para o lado "atras" (vetor)
  const d = Math.min(comp(dif(W, S)), l1 + l2 - 1e-6), u = esc(dif(W, S), 1 / comp(dif(W, S)));
  const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s = Math.sqrt(Math.max(0, 1 - c * c));
  let n = [-u[1], u[0]]; if (n[0] * atras[0] + n[1] * atras[1] < 0) n = esc(n, -1);
  return soma(S, soma(esc(u, l1 * c), esc(n, l1 * s)));
}

const POSE = {
  flexao(ph) { // ângulo do cotovelo 172° -> 80°, corpo reto, mãos sob os ombros
    const A = [0, .05], comp_ = L.canela + L.coxa + L.tronco, xh = 1.32;
    const e = (172 - 92 * ph) * Math.PI / 180, d = Math.sqrt(L.braco ** 2 + L.antebraco ** 2 - 2 * L.braco * L.antebraco * Math.cos(e));
    let lo = 0, hi = .6;
    for (let i = 0; i < 40; i++) { const th = (lo + hi) / 2, S = [comp_ * Math.cos(th), .05 + comp_ * Math.sin(th)]; if (comp(dif(S, [xh, 0])) > d) hi = th; else lo = th; }
    const th = lo, dir = [Math.cos(th), Math.sin(th)];
    const K = soma(A, esc(dir, L.canela)), H = soma(K, esc(dir, L.coxa)), S = soma(H, esc(dir, L.tronco)), W = [xh, 0];
    const E = ik(S, W, L.braco, L.antebraco, [-1, .2]);
    const C = soma(S, esc(dir, L.cab + .06));
    return { A, K, H, S, E, W, C, pe: [-.06, 0] };
  },
  agachamento(ph) { // joelho 178° -> 85°, tronco acompanha a canela
    const A = [0, .08], k = (178 - 93 * ph) * Math.PI / 180, s = (180 - k * 180 / Math.PI) * .42 * Math.PI / 180;
    const K = soma(A, [L.canela * Math.sin(s), L.canela * Math.cos(s)]);
    const u = esc(dif(A, K), 1 / L.canela);
    let v = rot(u, k); if (v[0] > 0) v = rot(u, -k);
    const H = soma(K, esc(v, L.coxa));
    const lean = s * 1.05 + .05, S = soma(H, [L.tronco * Math.sin(lean), L.tronco * Math.cos(lean)]);
    const braco = [Math.cos(-.05 * ph), Math.sin(-.05 * ph)];
    const E = soma(S, esc([.95, -.3 + .3 * ph], L.braco)), W = soma(E, esc(braco, L.antebraco));
    const C = soma(S, [Math.sin(lean) * .14, Math.cos(lean) * .14]);
    return { A, K, H, S, E, W, C, pe: [.2, 0] };
  },
  abdominal(ph) { // tronco 0° -> 32°, joelhos a 90°, pés no chão
    const H = [0, .1], a = (32 * ph) * Math.PI / 180;
    const S = soma(H, [-L.tronco * Math.cos(a), .02 + L.tronco * Math.sin(a)]);
    const K = soma(H, [L.coxa * Math.cos(.9), L.coxa * Math.sin(.9)]), A = [K[0] + .3, .06];
    const C = soma(S, [-Math.cos(a + .12 * ph) * .15, Math.sin(a + .12 * ph) * .15 + .03]);
    const tr = dif(H, S), E = soma(S, soma(esc(tr, .35), [0, .1])), W = soma(S, soma(esc(tr, .12), [0, .12]));
    return { A, K, H, S, E, W, C, pe: [A[0] + .16, 0] };
  }
};

// O que brilha em cada exercício: [de, até, frações ao longo do segmento, largura]
const BRILHO = {
  flexao: [['peito', 'S', 'H', .05, .3, .08, 'frente'], ['triceps', 'S', 'E', .1, .9, .06, 'cima'], ['ombro', 'S', 'S', 0, 0, .07], ['abdomen', 'S', 'H', .45, .95, .06, 'frente']],
  agachamento: [['quadriceps', 'H', 'K', .1, .9, .09, 'frente'], ['gluteos', 'H', 'H', 0, 0, .1, 'tras'], ['lombar', 'H', 'S', .05, .45, .05, 'tras']],
  abdominal: [['abdomen', 'H', 'S', .1, .8, .07, 'frente'], ['flexores', 'H', 'K', 0, .3, .06, 'frente'], ['pescoco', 'S', 'C', .2, .7, .04]]
};


// Onde marcar cada erro no boneco do usuário.
const MARCA = {
  flexao: { quadril: 'H', mao: 'W', cabeca: 'C', prof: 'E', topo: 'E', abre: 'E' },
  agachamento: { prof: 'H', tronco: 'S', calc: 'A', topo: 'K', valgo: 'K', desloca: 'H' },
  abdominal: { pescoco: 'C', pernas: 'K', pes: 'A', amp: 'S', tranco: 'S', giro: 'S' }
};
const CAIXA = { agachamento: [-.5, 0, .8, 1.5], flexao: [-.15, 0, 1.75, .9], abdominal: [-.8, 0, .75, .8] };
const lado = { frente: 1, tras: -1, cima: 1 };

function fasePadrao(x) { // 0 = topo, 1 = fundo; ciclo com pausas
  if (x < .1) return 0;
  if (x < .55) return (1 - Math.cos(Math.PI * (x - .1) / .45)) / 2;
  if (x < .62) return 1;
  if (x < .9) return (1 + Math.cos(Math.PI * (x - .62) / .28)) / 2;
  return 0;
}

// Desenha um boneco de músculos de lado.
function boneco(ctx, P, X, k, ex, o) {
  const seg = (a, b, r1, r2, cor) => {
    const A = X(a), B = X(b);
    ctx.lineCap = 'round';
    ctx.strokeStyle = o.contorno; ctx.lineWidth = (r1 + r2) * k + 3;
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    ctx.strokeStyle = cor; ctx.lineWidth = (r1 + r2) * k;
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
  };
  ctx.globalAlpha = o.alpha ?? 1;
  const pl = o.pele, pl2 = o.pele2 || o.pele;
  seg(P.A, P.pe, .03, .025, pl2);
  seg(P.A, P.K, .04, .055, pl2); seg(P.K, P.H, .06, .08, pl);
  seg(P.H, P.S, .09, .1, pl);
  seg(P.S, P.E, .05, .04, pl); seg(P.E, P.W, .035, .03, pl2);
  const C = X(P.C);
  ctx.fillStyle = o.contorno; ctx.beginPath(); ctx.arc(C[0], C[1], L.cab * k * .8 + 1.5, 0, 7); ctx.fill();
  ctx.fillStyle = pl; ctx.beginPath(); ctx.arc(C[0], C[1], L.cab * k * .8, 0, 7); ctx.fill();
  if (o.musculos) for (const [id, de, ate, f1, f2, larg, ld] of BRILHO[ex]) {
    const cor = o.demais.includes(id) ? '#ef4444' : o.alvo.includes(id) ? '#16c47f' : '#f5a623';
    ctx.shadowColor = cor; ctx.shadowBlur = 12;
    const a = P[de], b = P[ate];
    if (de === ate) { const Q = X(a); ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(Q[0], Q[1], larg * k, 0, 7); ctx.fill(); }
    else {
      const v = dif(b, a), n = esc([-v[1], v[0]], (lado[ld] || 0) * .9 / (comp(v) || 1));
      const p1 = soma(soma(a, esc(v, f1)), esc(n, larg)), p2 = soma(soma(a, esc(v, f2)), esc(n, larg));
      const A = X(p1), B = X(p2);
      ctx.strokeStyle = cor; ctx.lineCap = 'round'; ctx.lineWidth = larg * 1.4 * k;
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
}

function etiqueta(ctx, x, y, txt, cor, w, n = 0) {
  ctx.font = '600 13px Outfit, sans-serif';
  const tw = ctx.measureText(txt).width + 16, h = 24;
  let bx = Math.min(Math.max(6, x - tw / 2), w - tw - 6), by = Math.max(26 + n * 28, y - 44 - n * 30);
  ctx.strokeStyle = cor; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x, by + h); ctx.stroke();
  ctx.fillStyle = cor; ctx.beginPath(); ctx.roundRect?.(bx, by, tw, h, 8) ?? ctx.rect(bx, by, tw, h); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(txt, bx + 8, by + 16.5);
}

// Animação: modos 'certo', 'sobrepor' e 'lado' (correto em cima, você embaixo).
export function criaAnimacao(canvas, ex, opcoes = {}) {
  const ctx = canvas.getContext('2d');
  const alvo = opcoes.alvo || [], demais = opcoes.demais || [], erros = opcoes.erros || [];
  let seq = null, modo = 'certo', vel = 1, tocando = true, u = 0, ult = performance.now(), raf = 0, aoMudar = null;
  const durUsuario = () => seq ? Math.min(5, Math.max(1.6, seq.dur || 2.5)) : 3.2;
  function poseCerta(prog) { return POSE[ex](seq && modo !== 'certo' ? seq[Math.round(prog * (seq.length - 1))].ph : fasePadrao(prog)); }
  function desenha() {
    const agora = performance.now();
    if (tocando) { u = (u + (agora - ult) / 1000 * vel / durUsuario()) % 1; aoMudar?.(u); }
    ult = agora;
    const w = canvas.clientWidth || 320, h = canvas.clientHeight || 220, dpr = devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // cores do tema (as variáveis usam light-dark(), então resolvemos pela propriedade color)
    const cor = (v, pad) => { canvas.style.color = `var(${v}, ${pad})`; return getComputedStyle(canvas).color || pad; };
    const pele = cor('--pele', '#64748b'), contorno = cor('--contorno', '#1e293b'), chao = cor('--chao', '#94a3b8');
    const cx = CAIXA[ex];
    const vista = (y0, alt) => {
      const k = Math.min(w / (cx[2] - cx[0]), (alt - 34) / (cx[3] - cx[1])) * .88;
      const ox = (w - (cx[2] + cx[0]) * k) / 2, oy = y0 + alt - 14;
      ctx.strokeStyle = chao; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(12, oy + 2); ctx.lineTo(w - 12, oy + 2); ctx.stroke();
      return { k, X: p => [ox + p[0] * k, oy - p[1] * k] };
    };
    const certo = poseCerta(u);
    const q = seq ? seq[Math.round(u * (seq.length - 1))] : null;
    const titulo = (txt, y, cor) => { ctx.font = '700 13px Outfit, sans-serif'; ctx.fillStyle = cor; ctx.fillText(txt, 12, y); };
    const marcas = (P, V) => {
      let n = 0;
      for (const e of erros) {
        const j = MARCA[ex]?.[e.chave]; if (!j || !P[j]) continue;
        const [x, y] = V.X(P[j]);
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.stroke();
        etiqueta(ctx, x, y, e.titulo, '#ef4444', w, n++);
      }
    };
    if (modo === 'lado' && q) {
      const V1 = vista(0, h / 2), V2 = vista(h / 2, h / 2);
      titulo('CORRETO', 18, '#16a36b');
      boneco(ctx, certo, V1.X, V1.k, ex, { pele, contorno, alvo, demais: [], musculos: true });
      ctx.strokeStyle = chao; ctx.globalAlpha = .4; ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke(); ctx.globalAlpha = 1;
      titulo('VOCÊ', h / 2 + 18, '#ef4444');
      boneco(ctx, q, V2.X, V2.k, ex, { pele: '#f87171', pele2: '#fca5a5', contorno: '#7f1d1d', alvo, demais, musculos: false });
      marcas(q, V2);
    } else {
      const V = vista(0, h);
      if (modo === 'sobrepor' && q) {
        boneco(ctx, certo, V.X, V.k, ex, { pele, contorno, alvo, demais: [], musculos: true, alpha: .9 });
        boneco(ctx, q, V.X, V.k, ex, { pele: '#ef4444', contorno: '#7f1d1d', alvo, demais, musculos: false, alpha: .5 });
        marcas(q, V);
        ctx.font = '700 13px Outfit, sans-serif';
        ctx.fillStyle = '#16a36b'; ctx.fillText('● Correto', 12, 18); ctx.fillStyle = '#ef4444'; ctx.fillText('● Você', 92, 18);
      } else {
        boneco(ctx, certo, V.X, V.k, ex, { pele, contorno, alvo, demais: [], musculos: true });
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

// Converte uma repetição do usuário (vídeo de lado) para o sistema da animação:
// âncora no pé (ou quadril, no abdominal), escala pelo tamanho do corpo, virada
// para o mesmo lado da figura, e a fase (0 topo, 1 fundo) para sincronizar.
export function repDoUsuario(ex, F, ladoCorpo, rep, serie) {
  if (!rep) return null;
  const J = ladoCorpo === 'l' ? { S: 11, E: 13, W: 15, H: 23, K: 25, A: 27, Ear: 7, F: 31 } : { S: 12, E: 14, W: 16, H: 24, K: 26, A: 28, Ear: 8, F: 32 };
  const f0 = F[rep.a]; if (!f0?.p) return null;
  const pt = (f, i) => [f.p[i][0], -f.p[i][1]];
  const ref = ex === 'abdominal' ? pt(f0, J.H) : pt(f0, J.A);
  const tam = comp(dif(pt(f0, J.A), pt(f0, J.K))) + comp(dif(pt(f0, J.K), pt(f0, J.H))) + comp(dif(pt(f0, J.H), pt(f0, J.S)));
  const escala = (L.canela + L.coxa + L.tronco) / (tam || 1);
  let vira = 1;
  if (ex === 'flexao') vira = Math.sign(pt(f0, J.S)[0] - pt(f0, J.A)[0]) || 1;
  if (ex === 'abdominal') vira = -(Math.sign(pt(f0, J.S)[0] - pt(f0, J.H)[0]) || 1);
  if (ex === 'agachamento') vira = Math.sign(pt(f0, J.F)[0] - pt(f0, J.A)[0]) || 1;
  const base = ex === 'abdominal' ? [0, .1] : ex === 'flexao' ? [0, .05] : [0, .08];
  const s0 = serie[rep.a], s1 = serie[rep.b], out = [];
  for (let i = rep.a; i <= rep.c; i++) {
    const f = F[i]; if (!f?.p) continue;
    const T = j => { const p = dif(pt(f, j), ref); return soma(base, [p[0] * escala * vira, p[1] * escala]); };
    const ph = Number.isFinite(serie[i]) && s1 !== s0 ? Math.max(0, Math.min(1, (serie[i] - s0) / (s1 - s0))) : 0;
    const A = T(J.A);
    out.push({ A, K: T(J.K), H: T(J.H), S: T(J.S), E: T(J.E), W: T(J.W), C: T(J.Ear), pe: soma(A, [ex === 'flexao' ? -.06 : .18, -.04]), ph });
  }
  out.dur = F[rep.c].t - F[rep.a].t;
  return out.length > 2 ? out : null;
}

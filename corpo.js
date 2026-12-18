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

export function criaAnimacao(canvas, ex, opcoes = {}) {
  const ctx = canvas.getContext('2d');
  let t0 = performance.now(), raf = 0, usuario = null, mostraUsuario = false;
  const periodo = ex === 'abdominal' ? 3 : 3.2; // 2 s descendo/subindo + pausa
  const alvo = opcoes.alvo || [], demais = opcoes.demais || [];
  const ladoDoCorpo = { frente: 1, tras: -1, cima: 1, baixo: -1 };
  function fase(t) {
    const x = (t % periodo) / periodo;
    if (x < .1) return 0;
    if (x < .55) return (1 - Math.cos(Math.PI * (x - .1) / .45)) / 2; // desce em ~1,5 s
    if (x < .62) return 1;
    if (x < .9) return (1 + Math.cos(Math.PI * (x - .62) / .28)) / 2; // sobe em ~0,9 s
    return 0;
  }
  function desenha() {
    const w = canvas.clientWidth || 320, h = canvas.clientHeight || 220, dpr = devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const ph = fase((performance.now() - t0) / 1000);
    const P = POSE[ex](ph);
    const caixa = ex === 'agachamento' ? [-.5, 0, .8, 1.5] : ex === 'flexao' ? [-.15, 0, 1.75, .9] : [-.8, 0, .7, .8];
    const k = Math.min(w / (caixa[2] - caixa[0]), (h - 26) / (caixa[3] - caixa[1])) * .9;
    const ox = (w - (caixa[2] + caixa[0]) * k) / 2, oy = h - 22;
    const X = p => [ox + p[0] * k, oy - p[1] * k];
    // chão
    ctx.strokeStyle = 'rgba(148,163,184,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(8, oy + 2); ctx.lineTo(w - 8, oy + 2); ctx.stroke();
    const membro = (a, b, l1, l2, cor) => {
      const A = X(a), B = X(b);
      ctx.strokeStyle = cor; ctx.lineCap = 'round'; ctx.lineWidth = (l1 + l2) * k;
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    };
    const pele = getComputedStyle(canvas).getPropertyValue('--pele') || '#64748b';
    // corpo
    membro(P.A, P.pe, .03, .025, pele);
    membro(P.A, P.K, .04, .055, pele); membro(P.K, P.H, .06, .08, pele);
    membro(P.H, P.S, .09, .1, pele);
    membro(P.S, P.E, .05, .04, pele); membro(P.E, P.W, .035, .03, pele);
    ctx.fillStyle = pele; const C = X(P.C); ctx.beginPath(); ctx.arc(C[0], C[1], L.cab * k * .8, 0, 7); ctx.fill();
    // músculos em destaque
    for (const [id, de, ate, f1, f2, larg, lado] of BRILHO[ex]) {
      const cor = demais.includes(id) ? 'rgba(239,68,68,.95)' : alvo.includes(id) ? 'rgba(22,179,100,.95)' : 'rgba(245,166,35,.85)';
      const a = P[de], b = P[ate];
      if (de === ate) { const Q = X(a); ctx.fillStyle = cor; ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(Q[0], Q[1], larg * k, 0, 7); ctx.fill(); continue; }
      const v = dif(b, a), n = esc([-v[1], v[0]], (ladoDoCorpo[lado] || 0) * .9 / (comp(v) || 1));
      const p1 = soma(soma(a, esc(v, f1)), esc(n, larg)), p2 = soma(soma(a, esc(v, f2)), esc(n, larg));
      membro(p1, p2, larg * .7, larg * .7, cor);
    }
    // movimento do usuário por cima, para comparar
    if (mostraUsuario && usuario?.length) {
      const q = usuario[Math.min(usuario.length - 1, Math.floor(((performance.now() - t0) / 1000 % periodo) / periodo * usuario.length))];
      if (q) {
        ctx.strokeStyle = 'rgba(239,68,68,.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.setLineDash([8, 6]);
        const linha = (...ps) => { ctx.beginPath(); ps.forEach((p, i) => { const Q = X(p); i ? ctx.lineTo(Q[0], Q[1]) : ctx.moveTo(Q[0], Q[1]); }); ctx.stroke(); };
        linha(q.A, q.K, q.H, q.S, q.C); linha(q.S, q.E, q.W);
        ctx.setLineDash([]);
      }
    }
    raf = requestAnimationFrame(desenha);
  }
  desenha();
  return {
    usuario(seq) { usuario = seq; },
    comparar(sim) { mostraUsuario = sim; },
    reinicia() { t0 = performance.now(); },
    para() { cancelAnimationFrame(raf); }
  };
}

// Converte uma repetição do usuário (vídeo de lado) para o mesmo sistema da
// animação: âncora no pé (ou quadril, no abdominal), escala pelo tamanho do corpo
// e virada para o mesmo lado da figura.
export function repDoUsuario(ex, F, lado, rep) {
  if (!rep) return null;
  const J = lado === 'l' ? { S: 11, E: 13, W: 15, H: 23, K: 25, A: 27, Ear: 7 } : { S: 12, E: 14, W: 16, H: 24, K: 26, A: 28, Ear: 8 };
  const out = [];
  const f0 = F[rep.a]; if (!f0?.p) return null;
  const pt = (f, i) => [f.p[i][0], -f.p[i][1]];
  const ref = ex === 'abdominal' ? pt(f0, J.H) : pt(f0, J.A);
  const tam = comp(dif(pt(f0, J.A), pt(f0, J.K))) + comp(dif(pt(f0, J.K), pt(f0, J.H))) + comp(dif(pt(f0, J.H), pt(f0, J.S)));
  const escala = (L.canela + L.coxa + L.tronco) / (tam || 1);
  // para que lado a pessoa está virada
  let vira = 1;
  if (ex === 'flexao') vira = Math.sign(pt(f0, J.S)[0] - pt(f0, J.A)[0]) || 1;
  if (ex === 'abdominal') vira = -(Math.sign(pt(f0, J.S)[0] - pt(f0, J.H)[0]) || 1);
  if (ex === 'agachamento') { const fb = F[rep.b]; vira = Math.sign(pt(fb, J.K)[0] - pt(fb, J.H)[0]) || 1; }
  const base = ex === 'abdominal' ? [0, .1] : ex === 'flexao' ? [0, .05] : [0, .08];
  for (let i = rep.a; i <= rep.c; i++) {
    const f = F[i]; if (!f?.p) continue;
    const T = j => { const p = dif(pt(f, j), ref); return soma(base, [p[0] * escala * vira, p[1] * escala]); };
    out.push({ A: T(J.A), K: T(J.K), H: T(J.H), S: T(J.S), E: T(J.E), W: T(J.W), C: T(J.Ear) });
  }
  return out;
}

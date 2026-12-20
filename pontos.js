// Neurofit: limpeza dos pontos do corpo.
// A IA de visão erra de vez em quando: troca o braço esquerdo pelo direito
// (muito comum filmando de lado), deixa um ponto "pular" num quadro, ou perde
// um pedaço do corpo por um instante. Aqui corrigimos isso antes da análise.
// Quadro: { t, p: [[x, y, visibilidade] x33] (pixels), w: [[x, y, z] x33] (metros) }

// Pares esquerdo/direito, em grupos que trocam juntos.
const GRUPOS = [
  [[7, 8], [11, 12], [23, 24]],                       // tronco e cabeça (corpo todo espelhado)
  [[13, 14], [15, 16], [17, 18], [19, 20], [21, 22]], // braços
  [[25, 26], [27, 28], [29, 30], [31, 32]]            // pernas
];
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function escala(f) { // tamanho do tronco na imagem: referência para distâncias
  const S = [(f.p[11][0] + f.p[12][0]) / 2, (f.p[11][1] + f.p[12][1]) / 2];
  const H = [(f.p[23][0] + f.p[24][0]) / 2, (f.p[23][1] + f.p[24][1]) / 2];
  return Math.max(d2(S, H), d2(f.p[11], f.p[12]), 1);
}
function troca(f, pares) {
  for (const [a, b] of pares) {
    [f.p[a], f.p[b]] = [f.p[b], f.p[a]];
    if (f.w) [f.w[a], f.w[b]] = [f.w[b], f.w[a]];
  }
}

// Corrige as trocas de esquerda/direita comparando com o quadro anterior.
function corrigeTrocas(F) {
  let ant = null;
  for (const f of F) {
    if (!f.p) continue;
    if (ant) {
      for (const pares of GRUPOS) {
        let fica = 0, vira = 0;
        for (const [a, b] of pares) {
          fica += d2(f.p[a], ant.p[a]) + d2(f.p[b], ant.p[b]);
          vira += d2(f.p[a], ant.p[b]) + d2(f.p[b], ant.p[a]);
        }
        if (vira < fica * .6) troca(f, pares);
      }
    }
    ant = f;
  }
}

// Marca como perdidos os pontos invisíveis ou que pulam longe demais.
function marcaRuins(F) {
  const ruim = F.map(f => f.p ? f.p.map(q => q[2] < .25) : null);
  let ant = null;
  for (let k = 0; k < F.length; k++) {
    const f = F[k]; if (!f.p) continue;
    if (ant) {
      const e = escala(ant), dt = Math.max(1 / 30, f.t - ant.t);
      for (let i = 0; i < 33; i++) {
        // mais de 3 troncos por segundo de deslocamento é um salto impossível
        if (d2(f.p[i], ant.p[i]) / e / dt > 3.2 && !ruim[k][i]) ruim[k][i] = true;
      }
    }
    ant = f;
  }
  return ruim;
}

// Preenche pontos perdidos por interpolação (até ~0,6 s) e suaviza.
function preencheESuaviza(F, ruim) {
  const idx = F.map((f, k) => f.p ? k : -1).filter(k => k >= 0);
  if (idx.length < 3) return;
  for (let i = 0; i < 33; i++) {
    const ok = idx.filter(k => !ruim[k][i]);
    for (const k of idx) {
      if (!ruim[k][i]) continue;
      let a = -1, b = -1;
      for (const j of ok) { if (j < k) a = j; else { b = j; break; } }
      if (a < 0 || b < 0 || F[b].t - F[a].t > .6) continue;
      const u = (F[k].t - F[a].t) / (F[b].t - F[a].t);
      const lp = (P, Q) => P.map((x, n) => x + (Q[n] - x) * u);
      const vis = F[k].p[i][2];
      F[k].p[i] = lp(F[a].p[i], F[b].p[i]); F[k].p[i][2] = Math.max(vis, .3);
      if (F[k].w) F[k].w[i] = lp(F[a].w[i], F[b].w[i]);
    }
  }
  // suavização gaussiana sem atraso (olha para frente e para trás)
  const pesos = [.06, .24, .4, .24, .06];
  const P = idx.map(k => F[k].p.map(q => q.slice())), Wd = idx.map(k => F[k].w?.map(q => q.slice()));
  for (let n = 0; n < idx.length; n++) {
    const f = F[idx[n]];
    for (let i = 0; i < 33; i++) for (const [arr, src, dims] of [[f.p, P, 2], [f.w, Wd, 3]]) {
      if (!arr) continue;
      for (let d = 0; d < dims; d++) {
        let s = 0, ws = 0;
        for (let j = -2; j <= 2; j++) {
          const m = n + j; if (m < 0 || m >= idx.length) continue;
          if (Math.abs(F[idx[m]].t - f.t) > .35 || !src[m]) continue; // não mistura trechos separados
          s += src[m][i][d] * pesos[j + 2]; ws += pesos[j + 2];
        }
        if (ws) arr[i][d] = s / ws;
      }
    }
  }
}

// Devolve uma cópia limpa dos quadros.
export function limpa(F0) {
  const F = F0.map(f => f?.p ? { t: f.t, p: f.p.map(q => q.slice()), w: f.w?.map(q => q.slice()) } : { t: f?.t ?? 0 });
  corrigeTrocas(F);
  preencheESuaviza(F, marcaRuins(F));
  return F;
}

// De lado ou de frente? Compara a largura dos ombros/quadril com o tronco.
// Devolve 'lateral', 'frontal' ou null (não dá para ter certeza).
export function detectaVista(F) {
  const r = [];
  for (const f of F) {
    if (!f?.p) continue;
    const S = [(f.p[11][0] + f.p[12][0]) / 2, (f.p[11][1] + f.p[12][1]) / 2];
    const H = [(f.p[23][0] + f.p[24][0]) / 2, (f.p[23][1] + f.p[24][1]) / 2];
    const larg = (d2(f.p[11], f.p[12]) + d2(f.p[23], f.p[24]) * 1.3) / 2, tronco = d2(S, H) || 1;
    r.push(larg / tronco);
  }
  if (r.length < 5) return null;
  r.sort((a, b) => a - b);
  const m = r[Math.floor(r.length / 2)];
  return m < .3 ? 'lateral' : m > .55 ? 'frontal' : null;
}

// Filtro "One Euro" para o esqueleto ao vivo: tira a tremedeira sem atrasar
// os movimentos rápidos.
export function filtroVivo() {
  let ant = null, dAnt = null, tAnt = 0;
  const alfa = (fc, dt) => 1 / (1 + 1 / (2 * Math.PI * fc * dt));
  return (f, t) => {
    if (!f?.p) { ant = null; return f; }
    if (!ant) { ant = f.p.map(q => q.slice()); dAnt = f.p.map(() => [0, 0]); tAnt = t; return f; }
    const dt = Math.max(1e-3, t - tAnt); tAnt = t;
    const e = escala(f);
    const out = f.p.map((q, i) => {
      const r = [0, 0, q[2]];
      for (let d = 0; d < 2; d++) {
        const dx = (q[d] - ant[i][d]) / dt, ad = alfa(1, dt);
        dAnt[i][d] = ad * dx + (1 - ad) * dAnt[i][d];
        const fc = 1.2 + .9 * Math.abs(dAnt[i][d]) / e; // mais rápido = menos filtro
        const a = alfa(fc, dt);
        r[d] = a * q[d] + (1 - a) * ant[i][d];
      }
      return r;
    });
    ant = out.map(q => q.slice());
    return { ...f, p: out };
  };
}

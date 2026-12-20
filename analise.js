// Neurofit: motor de análise biomecânica.
// Recebe os quadros com os pontos do corpo (MediaPipe Pose) de um ou dois
// vídeos (de lado e de frente) e devolve repetições, checagens, nota e
// a estimativa de quanto cada músculo trabalha.
import { limpa } from './pontos.js';

export const MUSC = {
  peito: 'Peito', ombro: 'Ombros', triceps: 'Tríceps', biceps: 'Bíceps', antebraco: 'Antebraço', abdomen: 'Abdômen', obliquos: 'Oblíquos',
  flexores: 'Flexores do quadril', quadriceps: 'Quadríceps', gluteos: 'Glúteos', posterior: 'Posterior da coxa',
  adutores: 'Adutores', lombar: 'Lombar', pescoco: 'Pescoço', panturrilha: 'Panturrilha'
};

export const EXERCICIOS = {
  flexao: {
    nome: 'Flexão', alvo: ['peito', 'triceps'], met: 3.8, angulo: 'Cotovelo',
    base: { peito: 45, triceps: 25, ombro: 20, abdomen: 10, lombar: 0 },
    vistas: {
      lateral: { nome: 'De lado', dica: 'Celular deitado no chão, a 2 m. Do pé à cabeça no quadro.', ve: 'profundidade, quadril, mãos e cabeça' },
      frontal: { nome: 'De frente', dica: 'Celular em pé no chão, a 1,5 m da sua cabeça.', ve: 'abertura dos cotovelos e equilíbrio dos braços' }
    }
  },
  agachamento: {
    nome: 'Agachamento', alvo: ['quadriceps', 'gluteos'], met: 5, angulo: 'Joelho',
    base: { quadriceps: 40, gluteos: 30, lombar: 12, posterior: 5, adutores: 5, abdomen: 8, panturrilha: 0 },
    vistas: {
      lateral: { nome: 'De lado', dica: 'Celular na altura do quadril, a 2–3 m. Pés no quadro.', ve: 'profundidade, tronco e calcanhar' },
      frontal: { nome: 'De frente', dica: 'Celular na altura do quadril, a 2–3 m, de frente.', ve: 'joelhos entrando e corpo pendendo' }
    }
  },
  abdominal: {
    nome: 'Abdominal', alvo: ['abdomen', 'obliquos'], met: 3.8, angulo: 'Tronco',
    base: { abdomen: 55, flexores: 20, obliquos: 12, pescoco: 5, lombar: 8 },
    vistas: {
      lateral: { nome: 'De lado', dica: 'Celular deitado no chão, a 2 m. Da cabeça aos pés no quadro.', ve: 'altura da subida, pescoço e pés' },
      frontal: { nome: 'De frente', dica: 'Celular em pé no chão, a 2 m dos seus pés.', ve: 'se o tronco gira ou puxa de um lado' }
    }
  },
  rosca: {
    nome: 'Rosca direta', alvo: ['biceps'], met: 3.5, angulo: 'Cotovelo',
    base: { biceps: 55, antebraco: 22, ombro: 10, abdomen: 5, lombar: 0 },
    vistas: {
      lateral: { nome: 'De lado', dica: 'Celular em pé, na altura da cintura, a 2 m. Corpo inteiro de lado.', ve: 'cotovelo indo à frente, balanço e amplitude' },
      frontal: { nome: 'De frente', dica: 'Celular em pé, na altura do peito, a 2 m, de frente.', ve: 'cotovelos abrindo e um braço subindo antes' }
    }
  }
};

// Pontos do MediaPipe. De lado usamos o ponto médio entre esquerda e direita:
// assim, se a IA trocar os lados, a medida não muda.
const PAR = { S: [11, 12], E: [13, 14], W: [15, 16], H: [23, 24], K: [25, 26], A: [27, 28], Hl: [29, 30], F: [31, 32], Ear: [7, 8] };
const PARTE = { S: 'ombros', E: 'cotovelos', W: 'mãos', H: 'quadril', K: 'joelhos', A: 'tornozelos', Hl: 'calcanhares', F: 'pés', Ear: 'cabeça' };
export const SEG = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32], [11, 7], [12, 8]];

const D = 180 / Math.PI;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + (a[2] || 0) * (b[2] || 0);
const len = a => Math.hypot(a[0], a[1], a[2] || 0);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, (a[2] || 0) / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ((a[2] || 0) + (b[2] || 0)) / 2];
const dist = (a, b) => len(sub(a, b));
function ang(a, b, c) { // ângulo em b
  const u = sub(a, b), v = sub(c, b), d = len(u) * len(v);
  return d ? Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d))) * D : NaN;
}
const p2 = (f, i) => [f.p[i][0], f.p[i][1], 0]; // ponto na imagem (pixels)
const w3 = (f, i) => f.w[i]; // ponto no mundo (metros)
const m2 = (f, k) => { const [a, b] = PAR[k]; return [(f.p[a][0] + f.p[b][0]) / 2, (f.p[a][1] + f.p[b][1]) / 2, 0]; };
const vis = (f, k) => Math.max(f.p[PAR[k][0]][2], f.p[PAR[k][1]][2]);
const med = a => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : NaN; };
const pct = (a, q) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * q))] : NaN; };

// Ângulo de um braço/perna em 3D, juntando os dois lados pelo quanto a IA enxerga cada um.
function ang3(f, k1, k2, k3) {
  let s = 0, n = 0;
  for (const l of [0, 1]) {
    const v = Math.min(f.p[PAR[k1][l]][2], f.p[PAR[k2][l]][2], f.p[PAR[k3][l]][2]) + .05;
    const a = ang(w3(f, PAR[k1][l]), w3(f, PAR[k2][l]), w3(f, PAR[k3][l]));
    if (Number.isFinite(a)) { s += a * v; n += v; }
  }
  return n ? s / n : NaN;
}

function suaviza(s, k = 2) {
  return s.map((x, i) => {
    if (!Number.isFinite(x)) return NaN;
    let t = 0, n = 0;
    for (let j = i - k; j <= i + k; j++) if (Number.isFinite(s[j])) { t += s[j]; n++; }
    return n ? t / n : NaN;
  });
}

// Conta repetições numa série de ângulos. restAlto: true quando a posição de
// descanso tem o ângulo maior (cotovelo/joelho estendido).
function contaReps(s, restAlto, faixaMin, F) {
  const v = s.filter(Number.isFinite).sort((a, b) => a - b);
  if (v.length < 8) return [];
  const lo = v[Math.floor(v.length * .05)], hi = v[Math.floor(v.length * .95)], r = hi - lo;
  if (r < faixaMin) return [];
  const trab = x => restAlto ? x < lo + r * .45 : x > hi - r * .45;
  const desc = x => restAlto ? x > hi - r * .3 : x < lo + r * .3;
  let est = 'd', ini = -1, ext = -1, ultDesc = -1;
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (!Number.isFinite(x)) continue;
    if (est === 'd') {
      if (desc(x)) ultDesc = i;
      else if (trab(x)) { est = 't'; ini = ultDesc >= 0 ? ultDesc : i; ext = i; }
    } else {
      if (restAlto ? x < s[ext] : x > s[ext]) ext = i;
      if (desc(x)) {
        // descarta "repetições" curtas demais (tremida da leitura)
        if (!F || F[i].t - F[ini].t > .45) out.push({ a: ini, b: ext, c: i });
        est = 'd'; ultDesc = i;
      }
    }
  }
  return out;
}

function janelaMax(s, i, j) { let m = -Infinity; for (let k = Math.max(0, i); k <= Math.min(s.length - 1, j); k++) if (s[k] > m) m = s[k]; return m; }

// Distância do ponto P até a reta AB, com sinal: positivo = P mais baixo
// na imagem (mais perto do chão) que a reta. Em unidades do comprimento AB.
function desvio(A, B, P) {
  const ab = sub(B, A), L = len(ab) || 1;
  const t = dot(sub(P, A), ab) / (L * L);
  const Q = [A[0] + ab[0] * t, A[1] + ab[1] * t];
  return (P[1] - Q[1]) / L;
}

// Abertura do cotovelo em relação ao tronco (3D, pontos do mundo):
// ~0° colado ao corpo, ~90° braço em T.
function aberturaCotovelo(f, lado) {
  const Ls = w3(f, 11), Rs = w3(f, 12), Lh = w3(f, 23), Rh = w3(f, 24);
  const X = norm(sub(Rs, Ls)), Y = norm(sub(mid(Ls, Rs), mid(Lh, Rh)));
  const S = lado === 'l' ? Ls : Rs, E = w3(f, lado === 'l' ? 13 : 14);
  const fora = lado === 'l' ? X.map(x => -x) : X;
  const v = sub(E, S);
  const Z = norm(cross(X, Y));
  const vPlano = [v[0] - Z[0] * dot(v, Z), v[1] - Z[1] * dot(v, Z), v[2] - Z[2] * dot(v, Z)];
  return Math.atan2(Math.max(0, dot(vPlano, fora)), Math.max(1e-3, -dot(vPlano, Y))) * D;
}
const abertura = f => (aberturaCotovelo(f, 'l') * (f.p[13][2] + .05) + aberturaCotovelo(f, 'r') * (f.p[14][2] + .05)) / (f.p[13][2] + f.p[14][2] + .1);

const PESO = { ok: 0, info: 0, leve: .6, atencao: 1.5, erro: 2.5 };
// Uma checagem: o que foi medido, se está certo e, se não, como corrigir.
const chk = (chave, nome, status, valor, ideal, o = {}) => ({ chave, nome, status, valor, ideal, titulo: nome, dica: '', detalhe: '', risco: '', musculos: '', reps: [], seg: [], delta: {}, ...o });
const graus = x => Number.isFinite(x) ? Math.round(x) + '°' : '–';
const seg2 = x => Number.isFinite(x) ? x.toFixed(1).replace('.', ',') + ' s' : '–';

// Ferramentas comuns a todos os exercícios.
function kit(F, reps) {
  const sel = fn => reps.filter(fn).map(r => r.n);
  const metade = x => x.length > 0 && x.length >= Math.ceil(reps.length / 2);
  // A IA enxergou estas partes durante as repetições?
  const viu = ks => {
    const v = [];
    for (const r of reps) for (let i = r.a; i <= r.c; i++) if (F[i]?.p) v.push(Math.min(...ks.map(k => vis(F[i], k))));
    return med(v) >= .5;
  };
  // Só aceita a checagem se as partes do corpo dela apareceram bem.
  const se = (ks, c) => {
    if (viu(ks)) return c;
    const partes = [...new Set(ks.map(k => PARTE[k]))];
    return chk(c.chave, c.nome, 'info', 'não deu para ver', c.ideal, { partes, titulo: c.nome });
  };
  return { sel, metade, viu, se };
}
const elevMundo = f => { const S = mid(w3(f, 11), w3(f, 12)), H = mid(w3(f, 23), w3(f, 24)), v = sub(S, H); return Math.atan2(-v[1], Math.hypot(v[0], v[2])) * D; };
const serieOk = (F, ks, fn) => F.map(f => f?.p && ks.every(k => vis(f, k) > .3) ? fn(f) : NaN);

// ---------------------------------------------------------------- Flexão
function flexao(F, vista) {
  const lat = vista === 'lateral';
  // ângulo real (3D) do cotovelo: de lado, com o cotovelo aberto, o ângulo na imagem quase não muda
  const cot = suaviza(serieOk(F, ['S', 'E', 'W'], f => ang3(f, 'S', 'E', 'W')));
  const reps = contaReps(cot, true, 20, F).map((r, n) => {
    const fb = F[r.b];
    const o = { n: n + 1, ...r, t: fb.t, prof: cot[r.b], desc: F[r.b].t - F[r.a].t, sub: F[r.c].t - F[r.b].t };
    o.topo = Math.max(cot[r.a], janelaMax(cot, r.c, r.c + 6));
    o.abre = abertura(fb);
    if (lat) {
      o.ajoelhado = ang(m2(fb, 'H'), m2(fb, 'K'), m2(fb, 'A')) < 140;
      const pe = o.ajoelhado ? 'K' : 'A';
      const ds = [];
      for (let i = r.a; i <= r.c; i++) { const f = F[i]; if (f?.p) ds.push(desvio(m2(f, 'S'), m2(f, pe), m2(f, 'H'))); }
      o.sag = pct(ds, .85); o.pike = pct(ds, .15);
      const S = m2(fb, 'S'), H = m2(fb, 'H'), W = m2(fb, 'W'), E = m2(fb, 'E');
      o.mao = (W[0] - S[0]) * (Math.sign(S[0] - H[0]) || 1) / (dist(S, E) || 1);
      o.cab = -desvio(H, S, m2(fb, 'Ear')); // negativo = cabeça caindo
    } else {
      o.assim = ang(w3(fb, 11), w3(fb, 13), w3(fb, 15)) - ang(w3(fb, 12), w3(fb, 14), w3(fb, 16));
    }
    return o;
  });
  const { sel, metade, se } = kit(F, reps);
  const C = [], notas = [];
  if (reps.length) {
    if (lat && reps.some(r => r.ajoelhado)) notas.push('Flexão com joelhos apoiados: o alinhamento foi medido do ombro ao joelho.');
    const prof = med(reps.map(r => r.prof)), p1 = sel(r => r.prof > 112), p2_ = sel(r => r.prof > 95);
    C.push(se(['S', 'E', 'W'], metade(p1)
      ? chk('prof', 'Profundidade', 'atencao', graus(prof), '90° ou menos', { titulo: 'Descida curta', dica: 'Desça até o peito ficar a um punho do chão.', detalhe: `O cotovelo só dobra até ${graus(prof)}.`, musculos: 'O peito quase não trabalha; tríceps e ombro fazem o serviço.', risco: 'Baixo risco, mas você perde ganho de peito.', reps: p1, seg: [11, 13, 15, 12, 14, 16], delta: { peito: -12, triceps: 6, ombro: 6 } })
      : metade(p2_) ? chk('prof', 'Profundidade', 'leve', graus(prof), '90° ou menos', { titulo: 'Falta pouco para descer tudo', dica: 'Desça mais 3 a 5 cm.', detalhe: `O cotovelo chega a ${graus(prof)}.`, reps: p2_, seg: [13, 14] })
      : chk('prof', 'Profundidade', 'ok', graus(prof), '90° ou menos')));

    const abre = med(reps.map(r => r.abre)), a1 = sel(r => r.abre > 72), a2 = sel(r => r.abre < 18);
    C.push(se(['S', 'E'], metade(a1)
      ? chk('abre', 'Abertura dos cotovelos', 'erro', graus(abre), '30° a 60°', { titulo: 'Cotovelos abertos demais', dica: 'Cotovelos a 45° do corpo, apontando para trás.', detalhe: `Seus braços ficam a ${graus(abre)} do tronco, quase em T.`, musculos: 'O ombro faz o trabalho que era do peito.', risco: 'Desgaste e dor na frente do ombro (manguito rotador).', reps: a1, seg: [11, 13, 12, 14], delta: { ombro: 15, triceps: -10, peito: -3 } })
      : metade(a2) ? chk('abre', 'Abertura dos cotovelos', 'leve', graus(abre), '30° a 60°', { titulo: 'Cotovelos muito colados', dica: 'Abra um pouco: 45° do corpo foca mais no peito.', detalhe: 'Assim a flexão vira mais de tríceps. Tudo bem se for de propósito.', reps: a2, seg: [13, 14], delta: { triceps: 12, peito: -7, ombro: -5 } })
      : chk('abre', 'Abertura dos cotovelos', 'ok', graus(abre), '30° a 60°')));

    const t1 = sel(r => r.topo < 150);
    C.push(se(['S', 'E', 'W'], metade(t1) ? chk('topo', 'Braços no topo', 'leve', graus(med(reps.map(r => r.topo))), 'estendidos', { titulo: 'Braços não estendem no topo', dica: 'Empurre o chão até os braços ficarem retos.', reps: t1, seg: [13, 14] }) : chk('topo', 'Braços no topo', 'ok', 'estendidos', 'estendidos')));

    if (lat) {
      const sag = med(reps.map(r => r.sag)), s1 = sel(r => r.sag > .07), k1 = sel(r => r.pike < -.1);
      C.push(se(['S', 'H', 'K'], metade(s1) ? chk('quadril', 'Linha do corpo', sag > .11 ? 'erro' : 'atencao', 'quadril baixo', 'reta', { titulo: 'Quadril caindo', dica: 'Contraia glúteos e abdômen: corpo reto como tábua.', detalhe: 'A lombar afunda durante a repetição.', musculos: 'Abdômen desligado; a lombar segura o corpo.', risco: 'Dor lombar com o tempo.', reps: s1, seg: [11, 23, 25, 27, 12, 24, 26, 28], delta: { abdomen: -4, lombar: 8 } })
        : metade(k1) ? chk('quadril', 'Linha do corpo', 'atencao', 'quadril alto', 'reta', { titulo: 'Quadril alto (corpo em V)', dica: 'Abaixe o quadril até alinhar ombro, quadril e pé.', musculos: 'O peso vai para os ombros e sai do peito.', risco: 'Sobrecarga no ombro.', reps: k1, seg: [11, 23, 12, 24], delta: { ombro: 8, peito: -8 } })
        : chk('quadril', 'Linha do corpo', 'ok', 'reta', 'reta')));

      const h1 = sel(r => r.mao > .5);
      C.push(se(['S', 'E', 'W'], metade(h1) ? chk('mao', 'Posição das mãos', 'atencao', 'à frente', 'sob os ombros', { titulo: 'Mãos à frente dos ombros', dica: 'Mãos logo abaixo dos ombros, na linha do meio do peito.', musculos: 'O ombro trabalha mais e o peito menos.', risco: 'Tensão na frente do ombro.', reps: h1, seg: [13, 15, 14, 16], delta: { ombro: 10, peito: -10 } }) : chk('mao', 'Posição das mãos', 'ok', 'sob os ombros', 'sob os ombros')));

      const c1 = sel(r => r.cab < -.14), c2 = sel(r => r.cab > .2);
      C.push(se(['Ear', 'S'], metade(c1) ? chk('cabeca', 'Cabeça', 'leve', 'caindo', 'alinhada', { titulo: 'Cabeça caindo', dica: 'Olhe para o chão um pouco à frente das mãos.', risco: 'Tensão no pescoço.', reps: c1, seg: [7, 8, 11, 12] })
        : metade(c2) ? chk('cabeca', 'Cabeça', 'leve', 'para cima', 'alinhada', { titulo: 'Pescoço esticado para cima', dica: 'Cabeça alinhada com a coluna.', risco: 'Tensão na nuca.', reps: c2, seg: [7, 8, 11, 12] })
        : chk('cabeca', 'Cabeça', 'ok', 'alinhada', 'alinhada')));
    } else {
      const as = med(reps.map(r => r.assim));
      C.push(se(['E', 'W'], Math.abs(as) > 15 ? chk('assim', 'Equilíbrio dos braços', 'atencao', graus(Math.abs(as)) + ' de diferença', 'iguais', { titulo: `Braço ${as > 0 ? 'direito' : 'esquerdo'} dobra mais`, dica: 'Desça devagar, dobrando os dois cotovelos igual.', musculos: 'Um lado do peito e do ombro trabalha mais.', risco: 'Desequilíbrio de força.', reps: reps.map(r => r.n), seg: [13, 14] }) : chk('assim', 'Equilíbrio dos braços', 'ok', 'iguais', 'iguais')));
    }
    const d1 = sel(r => r.desc < .45);
    C.push(metade(d1) ? chk('tempo', 'Ritmo da descida', 'leve', seg2(med(reps.map(r => r.desc))), '1 a 2 s', { titulo: 'Descida rápida demais', dica: 'Conte 2 segundos para descer.', risco: 'Impacto em ombros e cotovelos.', reps: d1 }) : chk('tempo', 'Ritmo da descida', 'ok', seg2(med(reps.map(r => r.desc))), '1 a 2 s'));
  }
  return { serie: cot, nomeSerie: 'Cotovelo', reps, C, notas };
}

// ---------------------------------------------------------- Agachamento
function agachamento(F, vista) {
  const lat = vista === 'lateral';
  const joe = suaviza(serieOk(F, ['H', 'K', 'A'], f => lat ? ang(m2(f, 'H'), m2(f, 'K'), m2(f, 'A')) : ang3(f, 'H', 'K', 'A')));
  const f0 = F.find(f => f?.p);
  const reps = contaReps(joe, true, 30, F).map((r, n) => {
    const fb = F[r.b], fa = F[r.a]?.p ? F[r.a] : f0;
    const o = { n: n + 1, ...r, t: fb.t, prof: joe[r.b], desc: F[r.b].t - F[r.a].t, sub: F[r.c].t - F[r.b].t, topo: Math.max(joe[r.a], janelaMax(joe, r.c, r.c + 6)) };
    if (lat) {
      const S = m2(fb, 'S'), H = m2(fb, 'H'), K = m2(fb, 'K'), A = m2(fb, 'A'), Hl = m2(fb, 'Hl'), Ft = m2(fb, 'F');
      o.abaixo = H[1] >= K[1] - (dist(H, K) + dist(K, A)) * .02;
      o.tronco = Math.atan2(Math.abs(S[0] - H[0]), H[1] - S[1]) * D;
      o.canela = Math.atan2(Math.abs(K[0] - A[0]), A[1] - K[1]) * D;
      const pe = dist(Hl, Ft) || 1, canela = dist(K, A) || 1;
      // calcanhar subindo: compara com a posição em pé, medido pela canela (mais estável que o pé)
      o.calc = (m2(fa, 'Hl')[1] - Hl[1]) / canela - (m2(fa, 'F')[1] - Ft[1]) / canela;
      o.joelhoFrente = (K[0] - Ft[0]) * (Math.sign(Ft[0] - Hl[0]) || 1) / pe;
    } else {
      const span = (f, a, b) => Math.abs(f.p[a][0] - f.p[b][0]);
      o.valgo = (span(fb, 25, 26) / (span(fb, 27, 28) || 1)) / ((span(fa, 25, 26) / (span(fa, 27, 28) || 1)) || 1);
      const mh = mid(p2(fb, 23), p2(fb, 24)), ma = mid(p2(fb, 27), p2(fb, 28)), lw = fb.p[23][0] - fb.p[24][0];
      o.desloca = (mh[0] - ma[0]) / (Math.abs(lw) || 1) * Math.sign(lw); // + = para a esquerda da pessoa
    }
    return o;
  });
  const { sel, metade, se } = kit(F, reps);
  const C = [], notas = [];
  if (reps.length) {
    const prof = med(reps.map(r => r.prof));
    const raso = sel(r => r.prof > 120 && !r.abaixo), meio = sel(r => r.prof > 102 && !r.abaixo);
    C.push(se(['H', 'K', 'A'], metade(raso)
      ? chk('prof', 'Profundidade', 'atencao', graus(prof), 'coxa paralela (≈90°)', { titulo: 'Agachamento raso', dica: 'Desça até a coxa ficar paralela ao chão.', detalhe: `O joelho só dobra até ${graus(prof)}.`, musculos: 'Só o quadríceps trabalha; glúteo fica de fora.', risco: 'Baixo risco, pouco resultado.', reps: raso, seg: [23, 25, 27, 24, 26, 28], delta: { gluteos: -15, adutores: -3, posterior: -2 } })
      : metade(meio) ? chk('prof', 'Profundidade', 'leve', graus(prof), 'coxa paralela (≈90°)', { titulo: 'Falta pouco para a paralela', dica: 'Desça mais um pouco com o calcanhar no chão.', reps: meio, seg: [23, 25, 24, 26], delta: { gluteos: -7 } })
      : chk('prof', 'Profundidade', 'ok', graus(prof), 'coxa paralela (≈90°)')));
    if (lat) {
      const tr = med(reps.map(r => r.tronco)), ca = med(reps.map(r => r.canela)), t1 = sel(r => r.tronco > 50 && r.tronco - r.canela > 15);
      C.push(se(['S', 'H'], metade(t1) ? chk('tronco', 'Inclinação do tronco', 'atencao', graus(tr), 'parecida com a canela', { titulo: 'Tronco muito inclinado', dica: 'Peito aberto; deixe o joelho ir à frente.', detalhe: `Tronco a ${graus(tr)}, canela a ${graus(ca)}.`, musculos: 'Glúteo e lombar pegam a carga; quadríceps trabalha menos.', risco: 'Com peso, sobrecarrega a lombar.', reps: t1, seg: [11, 23, 12, 24], delta: { gluteos: 10, lombar: 10, quadriceps: -15 } }) : chk('tronco', 'Inclinação do tronco', 'ok', graus(tr), 'parecida com a canela')));
      const c1 = sel(r => r.calc > .12);
      C.push(se(['Hl', 'F', 'K'], metade(c1) ? chk('calc', 'Calcanhares', 'atencao', 'saindo do chão', 'no chão', { titulo: 'Calcanhar saindo do chão', dica: 'Peso no meio do pé e no calcanhar.', musculos: 'Quadríceps e joelho absorvem mais carga.', risco: 'Dor na frente do joelho (tendão patelar).', reps: c1, seg: [27, 29, 31, 28, 30, 32], delta: { quadriceps: 8, gluteos: -5, panturrilha: 4 } }) : chk('calc', 'Calcanhares', 'ok', 'no chão', 'no chão')));
      if (metade(sel(r => r.joelhoFrente > .6)) && !metade(c1)) notas.push('O joelho passa da ponta do pé: normal e seguro com o calcanhar no chão.');
    } else {
      const v1 = sel(r => r.valgo < .85);
      C.push(se(['K', 'A'], metade(v1) ? chk('valgo', 'Joelhos', 'erro', 'entrando', 'alinhados com os pés', { titulo: 'Joelhos entrando para dentro', dica: 'Empurre os joelhos para fora, na direção dos dedos.', musculos: 'Glúteo médio fraco; o ligamento segura o movimento.', risco: 'Risco de lesão no ligamento (LCA) e na patela.', reps: v1, seg: [23, 25, 27, 24, 26, 28], delta: { quadriceps: 5, gluteos: -8, adutores: 4 } }) : chk('valgo', 'Joelhos', 'ok', 'alinhados', 'alinhados com os pés')));
      const des = med(reps.map(r => r.desloca));
      C.push(se(['H', 'A'], Math.abs(des) > .35 ? chk('desloca', 'Equilíbrio', 'atencao', 'pende p/ ' + (des > 0 ? 'esquerda' : 'direita'), 'centro', { titulo: `Corpo pende para a ${des > 0 ? 'esquerda' : 'direita'}`, dica: 'Distribua o peso igual nos dois pés.', musculos: 'Uma perna trabalha mais que a outra.', risco: 'Sobrecarga no quadril e joelho do lado carregado.', reps: reps.map(r => r.n), seg: [23, 24] }) : chk('desloca', 'Equilíbrio', 'ok', 'centralizado', 'centro')));
    }
    const d1 = sel(r => r.desc < .6);
    C.push(metade(d1) ? chk('tempo', 'Ritmo da descida', 'leve', seg2(med(reps.map(r => r.desc))), '2 a 3 s', { titulo: 'Descida rápida demais', dica: 'Desça em 2 a 3 segundos.', risco: 'Impacto no joelho e lombar.', reps: d1 }) : chk('tempo', 'Ritmo da descida', 'ok', seg2(med(reps.map(r => r.desc))), '2 a 3 s'));
    const tp = sel(r => r.topo < 155);
    C.push(se(['H', 'K', 'A'], metade(tp) ? chk('topo', 'Extensão no topo', 'leve', graus(med(reps.map(r => r.topo))), 'em pé', { titulo: 'Não estende no topo', dica: 'Suba até ficar em pé e contraia o glúteo.', reps: tp, seg: [25, 26] }) : chk('topo', 'Extensão no topo', 'ok', 'completa', 'em pé')));
  }
  return { serie: joe, nomeSerie: 'Joelho', reps, C, notas };
}

// ------------------------------------------------------------ Abdominal
function abdominal(F, vista) {
  const lat = vista === 'lateral';
  const elev = suaviza(serieOk(F, ['S', 'H'], f => {
    if (!lat) return elevMundo(f);
    const S = m2(f, 'S'), H = m2(f, 'H');
    return Math.atan2(H[1] - S[1], Math.abs(S[0] - H[0])) * D;
  }));
  const reps = contaReps(elev, false, 12, F).map((r, n) => {
    const fb = F[r.b], fa = F[r.a]?.p ? F[r.a] : fb;
    const o = { n: n + 1, ...r, t: fb.t, prof: elev[r.b], desc: F[r.c].t - F[r.b].t, sub: F[r.b].t - F[r.a].t };
    if (lat) {
      const S = m2(fb, 'S'), H = m2(fb, 'H'), tronco = dist(S, H) || 1;
      const pesc = f => ang(m2(f, 'H'), m2(f, 'S'), m2(f, 'Ear'));
      o.pescoco = (180 - pesc(fb)) - (180 - pesc(fa));
      o.maoCabeca = dist(m2(fb, 'W'), m2(fb, 'Ear')) / tronco < .5;
      o.joelho = ang(m2(fb, 'H'), m2(fb, 'K'), m2(fb, 'A'));
      o.pe = (m2(fa, 'A')[1] - m2(fb, 'A')[1]) / tronco;
    } else {
      const L = w3(fb, 11), Rr = w3(fb, 12);
      o.giro = Math.atan2(L[1] - Rr[1], Math.hypot(L[0] - Rr[0], L[2] - Rr[2])) * D; // + = ombro direito mais alto
    }
    return o;
  });
  const { sel, metade, se } = kit(F, reps);
  const C = [], notas = [];
  if (reps.length) {
    const pico = med(reps.map(r => r.prof));
    const tipo = pico > 55 ? 'sit-up (subida completa)' : 'crunch (abdominal curto)';
    notas.push(`Tipo detectado: ${tipo}.`);
    C.push(pico < 15 ? chk('amp', 'Altura da subida', 'leve', graus(pico), '20° a 40° (crunch)', { titulo: 'Subida muito curta', dica: 'Tire as escápulas do chão, aproximando costelas do quadril.', reps: reps.map(r => r.n), seg: [11, 12, 23, 24], delta: { abdomen: -10 } }) : chk('amp', 'Altura da subida', 'ok', graus(pico), '20° a 40° (crunch)'));
    if (lat) {
      if (pico > 55) {
        const j1 = sel(r => r.joelho > 140);
        C.push(se(['H', 'K', 'A'], metade(j1) ? chk('pernas', 'Pernas', 'atencao', 'esticadas', 'joelhos a 90°', { titulo: 'Pernas esticadas na subida', dica: 'Dobre os joelhos, pés apoiados.', musculos: 'Os flexores do quadril puxam o tronco; o abdômen ajuda pouco.', risco: 'Tensão e dor na lombar.', reps: j1, seg: [23, 25, 27, 24, 26, 28], delta: { flexores: 30, abdomen: -15, lombar: 10 } })
          : chk('pernas', 'Subida completa', 'leve', graus(pico), 'até 40°', { titulo: 'Subida completa usa o quadril', dica: 'Para focar no abdômen, suba só até as escápulas saírem do chão.', musculos: 'Flexores do quadril ajudam bastante.', reps: reps.map(r => r.n), seg: [11, 12, 23, 24], delta: { flexores: 20, abdomen: -15, lombar: 5 } })));
      }
      const n1 = sel(r => r.pescoco > 30), maos = reps.some(r => r.maoCabeca);
      C.push(se(['Ear', 'S'], metade(n1) ? chk('pescoco', 'Pescoço', 'atencao', 'puxado', 'neutro', { titulo: 'Pescoço sendo puxado', dica: 'Espaço de uma laranja entre queixo e peito.', detalhe: maos ? 'As mãos atrás da cabeça estão puxando.' : 'O queixo cola no peito na subida.', musculos: 'O pescoço faz parte do esforço.', risco: 'Dor cervical.', reps: n1, seg: [7, 8, 11, 12], delta: { pescoco: 10 } }) : chk('pescoco', 'Pescoço', 'ok', 'neutro', 'neutro')));
      const p1 = sel(r => r.pe > .1);
      C.push(se(['A'], metade(p1) ? chk('pes', 'Pés', 'atencao', 'saindo do chão', 'apoiados', { titulo: 'Pés saindo do chão', dica: 'Mantenha os pés apoiados.', musculos: 'Os flexores do quadril assumem a subida.', risco: 'Tensão na lombar.', reps: p1, seg: [27, 28, 29, 30], delta: { flexores: 8 } }) : chk('pes', 'Pés', 'ok', 'apoiados', 'apoiados')));
    } else {
      const g = med(reps.map(r => r.giro));
      C.push(se(['S'], Math.abs(g) > 10 ? chk('giro', 'Simetria do tronco', 'atencao', graus(Math.abs(g)) + ' de giro', 'reto', { titulo: `Tronco gira para a ${g > 0 ? 'esquerda' : 'direita'}`, dica: 'Suba reto, com os dois ombros na mesma altura.', musculos: 'Um oblíquo trabalha mais que o outro.', risco: 'Tensão de um lado da lombar.', reps: reps.map(r => r.n), seg: [11, 12], delta: { obliquos: 6, abdomen: -4 } }) : chk('giro', 'Simetria do tronco', 'ok', 'reto', 'reto')));
    }
    const s1 = sel(r => r.sub < .35), d1 = sel(r => r.desc < .35);
    C.push(metade(s1) ? chk('tranco', 'Ritmo da subida', 'atencao', seg2(med(reps.map(r => r.sub))), '1 a 2 s', { titulo: 'Subida com tranco', dica: 'Suba em 1–2 s soltando o ar, segure 1 s.', musculos: 'O impulso faz o trabalho, não o abdômen.', risco: 'Irrita lombar e pescoço.', reps: s1, seg: [11, 12, 23, 24], delta: { abdomen: -8, flexores: 8 } }) : chk('tranco', 'Ritmo da subida', 'ok', seg2(med(reps.map(r => r.sub))), '1 a 2 s'));
    C.push(metade(d1) ? chk('tempo', 'Ritmo da descida', 'leve', seg2(med(reps.map(r => r.desc))), '2 s', { titulo: 'Descida sem controle', dica: 'Desça devagar, vértebra por vértebra.', reps: d1 }) : chk('tempo', 'Ritmo da descida', 'ok', seg2(med(reps.map(r => r.desc))), '2 s'));
  }
  return { serie: elev, nomeSerie: 'Tronco', reps, C, notas };
}

// --------------------------------------------------------- Rosca direta
function rosca(F, vista) {
  const lat = vista === 'lateral';
  const cot = suaviza(serieOk(F, ['S', 'E', 'W'], f => ang3(f, 'S', 'E', 'W')));
  const reps = contaReps(cot, true, 30, F).map((r, n) => {
    const fb = F[r.b];
    const o = { n: n + 1, ...r, t: fb.t, prof: cot[r.b], sub: F[r.b].t - F[r.a].t, desc: F[r.c].t - F[r.b].t };
    o.topo = Math.max(cot[r.a], janelaMax(cot, r.c, r.c + 6));
    if (lat) {
      // cotovelo indo à frente: ângulo do braço com o tronco no pico
      const flex = f => ang(m2(f, 'E'), m2(f, 'S'), m2(f, 'H'));
      o.ombro = flex(fb);
      // balanço do tronco durante a repetição
      const tr = [];
      for (let i = r.a; i <= r.c; i++) { const f = F[i]; if (f?.p) { const S = m2(f, 'S'), H = m2(f, 'H'); tr.push(Math.atan2(S[0] - H[0], H[1] - S[1]) * D); } }
      o.balanco = pct(tr, .95) - pct(tr, .05);
      const jo = [];
      for (let i = r.a; i <= r.c; i++) { const f = F[i]; if (f?.p) jo.push(ang(m2(f, 'H'), m2(f, 'K'), m2(f, 'A'))); }
      o.joelho = pct(jo, .05);
    } else {
      o.abre = abertura(fb);
      o.assim = ang(w3(fb, 11), w3(fb, 13), w3(fb, 15)) - ang(w3(fb, 12), w3(fb, 14), w3(fb, 16));
    }
    return o;
  });
  const { sel, metade, se } = kit(F, reps);
  const C = [], notas = [];
  if (reps.length) {
    const prof = med(reps.map(r => r.prof)), p1 = sel(r => r.prof > 85), p2_ = sel(r => r.prof > 65);
    C.push(se(['S', 'E', 'W'], metade(p1)
      ? chk('amp', 'Subida', 'atencao', graus(prof), '50° ou menos', { titulo: 'Subida curta', dica: 'Suba até o antebraço quase encostar no bíceps.', detalhe: `O cotovelo só fecha até ${graus(prof)}.`, musculos: 'O bíceps trabalha só no meio do movimento.', risco: 'Baixo risco, menos resultado.', reps: p1, seg: [13, 15, 14, 16], delta: { biceps: -10 } })
      : metade(p2_) ? chk('amp', 'Subida', 'leve', graus(prof), '50° ou menos', { titulo: 'Falta pouco no topo', dica: 'Suba mais um pouco e aperte o bíceps 1 s.', reps: p2_, seg: [13, 15, 14, 16] })
      : chk('amp', 'Subida', 'ok', graus(prof), '50° ou menos')));
    const t1 = sel(r => r.topo < 145);
    C.push(se(['S', 'E', 'W'], metade(t1) ? chk('topo', 'Braço embaixo', 'atencao', graus(med(reps.map(r => r.topo))), 'quase reto', { titulo: 'Não estica o braço embaixo', dica: 'Desça até o braço ficar quase reto, sem travar.', musculos: 'O bíceps perde a parte mais longa do movimento.', reps: t1, seg: [13, 15, 14, 16], delta: { biceps: -8, antebraco: 4 } }) : chk('topo', 'Braço embaixo', 'ok', 'estende', 'quase reto')));
    if (lat) {
      const om = med(reps.map(r => r.ombro)), o1 = sel(r => r.ombro > 38), o2 = sel(r => r.ombro > 25);
      C.push(se(['S', 'E', 'H'], metade(o1) ? chk('cotovelo', 'Cotovelo', 'erro', graus(om) + ' à frente', 'colado ao corpo', { titulo: 'Cotovelo indo para frente', dica: 'Deixe o cotovelo parado ao lado do corpo; só o antebraço sobe.', detalhe: `No topo, o braço vai ${graus(om)} à frente do tronco.`, musculos: 'O ombro (deltoide da frente) rouba o trabalho do bíceps.', risco: 'Sobrecarga na frente do ombro.', reps: o1, seg: [11, 13, 12, 14], delta: { ombro: 18, biceps: -12 } })
        : metade(o2) ? chk('cotovelo', 'Cotovelo', 'leve', graus(om) + ' à frente', 'colado ao corpo', { titulo: 'Cotovelo saindo um pouco', dica: 'Segure o cotovelo junto à costela no topo.', reps: o2, seg: [11, 13, 12, 14], delta: { ombro: 6, biceps: -4 } })
        : chk('cotovelo', 'Cotovelo', 'ok', 'parado', 'colado ao corpo')));
      const ba = med(reps.map(r => r.balanco)), b1 = sel(r => r.balanco > 12);
      C.push(se(['S', 'H'], metade(b1) ? chk('balanco', 'Tronco', ba > 20 ? 'erro' : 'atencao', graus(ba) + ' de balanço', 'parado', { titulo: 'Balançando o tronco', dica: 'Tronco parado: abdômen e glúteo contraídos. Se precisar balançar, diminua o peso.', detalhe: `O tronco vai e volta ${graus(ba)} em cada repetição.`, musculos: 'O impulso do corpo faz a força no lugar do bíceps.', risco: 'Sobrecarga na lombar.', reps: b1, seg: [11, 23, 12, 24], delta: { lombar: 12, biceps: -12, ombro: 4 } }) : chk('balanco', 'Tronco', 'ok', 'parado', 'parado')));
      const j1 = sel(r => r.joelho < 155);
      C.push(se(['H', 'K', 'A'], metade(j1) ? chk('pernas', 'Pernas', 'atencao', 'dobrando', 'paradas', { titulo: 'Usando as pernas para subir', dica: 'Joelhos levemente soltos e parados. Nada de dar impulso.', musculos: 'As pernas ajudam a jogar o peso.', reps: j1, seg: [23, 25, 27, 24, 26, 28], delta: { biceps: -6, quadriceps: 6 } }) : chk('pernas', 'Pernas', 'ok', 'paradas', 'paradas')));
    } else {
      const ab = med(reps.map(r => r.abre)), a1 = sel(r => r.abre > 28);
      C.push(se(['S', 'E'], metade(a1) ? chk('abre', 'Cotovelos', 'atencao', graus(ab) + ' para fora', 'junto ao corpo', { titulo: 'Cotovelos abrindo', dica: 'Mantenha os cotovelos junto às costelas, apontando para baixo.', musculos: 'O ombro entra no movimento.', risco: 'Tensão no ombro e no punho.', reps: a1, seg: [11, 13, 12, 14], delta: { ombro: 10, biceps: -6 } }) : chk('abre', 'Cotovelos', 'ok', 'junto ao corpo', 'junto ao corpo')));
      const as = med(reps.map(r => r.assim));
      C.push(se(['E', 'W'], Math.abs(as) > 20 ? chk('assim', 'Equilíbrio dos braços', 'atencao', graus(Math.abs(as)) + ' de diferença', 'iguais', { titulo: `Braço ${as > 0 ? 'direito' : 'esquerdo'} sobe antes`, dica: 'Suba os dois braços juntos, no mesmo ritmo.', musculos: 'Um bíceps trabalha mais que o outro.', risco: 'Desequilíbrio de força.', reps: reps.map(r => r.n), seg: [13, 14, 15, 16] }) : chk('assim', 'Equilíbrio dos braços', 'ok', 'iguais', 'iguais')));
    }
    const s1 = sel(r => r.sub < .45), d1 = sel(r => r.desc < .7);
    C.push(metade(s1) ? chk('tranco', 'Ritmo da subida', 'atencao', seg2(med(reps.map(r => r.sub))), '1 a 2 s', { titulo: 'Subida com tranco', dica: 'Suba em 1 a 2 segundos, sem jogar o peso.', musculos: 'O impulso faz parte do trabalho do bíceps.', risco: 'Tensão no cotovelo e na lombar.', reps: s1, seg: [13, 15, 14, 16], delta: { biceps: -8, ombro: 4, lombar: 4 } }) : chk('tranco', 'Ritmo da subida', 'ok', seg2(med(reps.map(r => r.sub))), '1 a 2 s'));
    C.push(metade(d1) ? chk('tempo', 'Ritmo da descida', 'leve', seg2(med(reps.map(r => r.desc))), '2 a 3 s', { titulo: 'Descida rápida demais', dica: 'Desça segurando o peso em 2 a 3 segundos.', musculos: 'A descida lenta é a parte que mais dá resultado.', reps: d1, seg: [13, 14] }) : chk('tempo', 'Ritmo da descida', 'ok', seg2(med(reps.map(r => r.desc))), '2 a 3 s'));
  }
  return { serie: cot, nomeSerie: 'Cotovelo', reps, C, notas };
}

const FN = { flexao, agachamento, abdominal, rosca };
// Checagens que a câmera de frente mede melhor que a de lado.
const MELHOR_DE_FRENTE = new Set(['abre', 'assim', 'valgo', 'desloca', 'giro']);

// Analisa um ou dois vídeos e junta o resultado.
// V: { lateral?: quadros, frontal?: quadros }. Os quadros devem vir limpos (limpa()).
export function analisa(ex, V) {
  const E = EXERCICIOS[ex];
  const por = {};
  for (const v of ['lateral', 'frontal']) if (V[v]?.length) {
    por[v] = FN[ex](V[v], v);
    por[v].cobertura = V[v].filter(f => f?.p).length / V[v].length;
  }
  const vs = Object.keys(por);
  const princ = por.lateral?.reps.length ? 'lateral' : por.frontal?.reps.length ? 'frontal' : vs[0];
  const chaves = [];
  for (const v of vs) for (const c of por[v].C) if (!chaves.includes(c.chave)) chaves.push(c.chave);
  const valida = c => c && c.status !== 'info';
  const checks = chaves.map(k => {
    const deL = por.lateral?.C.find(c => c.chave === k), deF = por.frontal?.C.find(c => c.chave === k);
    // prefere a câmera que mede melhor; se ela não viu, usa a outra
    let c = MELHOR_DE_FRENTE.has(k) ? (valida(deF) ? deF : valida(deL) ? deL : deF || deL) : (valida(deL) ? deL : valida(deF) ? deF : deL || deF);
    return { ...c, vista: c === deF ? 'frontal' : 'lateral' };
  });
  const m = { ...E.base };
  for (const c of checks) for (const [k, d] of Object.entries(c.delta)) m[k] = (m[k] || 0) + d;
  const tot = Object.values(m).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const somaBase = Object.values(E.base).reduce((a, b) => a + b, 0);
  const musculos = Object.entries(m).map(([id, v]) => {
    const pct = Math.round(Math.max(0, v) / tot * 100), base = Math.round((E.base[id] || 0) / somaBase * 100);
    const alvo = E.alvo.includes(id);
    return { id, nome: MUSC[id], pct, base, alvo, estado: alvo ? (pct < base - 4 ? 'pouco' : 'alvo') : (pct > base + 4 ? 'demais' : 'normal') };
  }).filter(x => x.pct > 0 || x.alvo).sort((a, b) => b.pct - a.pct);
  const ordem = { erro: 0, atencao: 1, leve: 2, ok: 3, info: 4 };
  checks.sort((a, b) => ordem[a.status] - ordem[b.status]);
  for (const c of checks) {
    const R = por[c.vista];
    const rp = R.reps.find(x => c.reps.includes(x.n));
    c.t = rp ? rp.t : null; c.i = rp ? rp.b : null;
  }
  // qualidade de cada repetição (na câmera principal)
  const P = por[princ];
  const qual = (P?.reps || []).map(r => {
    const cs = checks.filter(c => c.vista === princ && c.reps.includes(r.n) && c.status !== 'ok' && c.status !== 'info');
    return { n: r.n, t: r.t, status: cs.some(c => c.status === 'erro') ? 'erro' : cs.some(c => c.status === 'atencao') ? 'atencao' : cs.length ? 'leve' : 'ok', erros: cs.map(c => c.titulo) };
  });
  let nota = 10;
  for (const c of checks) nota -= PESO[c.status] || 0;
  const nReps = Math.max(...vs.map(v => por[v].reps.length), 0);
  const duracao = P?.reps.length ? (V[princ][P.reps[P.reps.length - 1].c].t - V[princ][P.reps[0].a].t) : 0;
  return {
    ex, vistas: vs, princ, por, checks, musculos, qual, duracao,
    reps: P ? P.reps : [], serie: P ? P.serie : [], nomeSerie: P ? P.nomeSerie : '',
    naoViu: [...new Set(checks.filter(c => c.status === 'info').flatMap(c => c.partes || []))],
    notas: [...new Set(vs.flatMap(v => por[v].notas))],
    nReps, nota: nReps ? Math.max(0, Math.round(nota * 10) / 10) : null
  };
}

// Calorias estimadas (fórmula MET) para a duração da série.
export function calorias(ex, segundos, kg) {
  if (!kg || !segundos) return null;
  return EXERCICIOS[ex].met * 3.5 * kg / 200 * (segundos / 60);
}

// Ângulo principal de um único quadro (para mostrar ao vivo na câmera).
export function anguloAoVivo(ex, vista, f) {
  return FN[ex]([f], vista).serie[0];
}
export function contaAoVivo(ex, vista, F) {
  return FN[ex](F, vista).reps.length;
}
export { limpa };

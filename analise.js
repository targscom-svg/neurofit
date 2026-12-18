// Neurofit: motor de análise biomecânica.
// Recebe os quadros com os pontos do corpo (MediaPipe Pose) de um ou dois
// vídeos (de lado e de frente) e devolve repetições, checagens, nota e
// a estimativa de quanto cada músculo trabalha.

export const MUSC = {
  peito: 'Peito', ombro: 'Ombros', triceps: 'Tríceps', abdomen: 'Abdômen', obliquos: 'Oblíquos',
  flexores: 'Flexores do quadril', quadriceps: 'Quadríceps', gluteos: 'Glúteos', posterior: 'Posterior da coxa',
  adutores: 'Adutores', lombar: 'Lombar', pescoco: 'Pescoço', panturrilha: 'Panturrilha'
};

export const EXERCICIOS = {
  flexao: {
    nome: 'Flexão', alvo: ['peito', 'triceps'],
    base: { peito: 45, triceps: 25, ombro: 20, abdomen: 10, lombar: 0 },
    vistas: {
      lateral: { nome: 'De lado', dica: 'Celular no chão, deitado, a 2 m. Corpo inteiro no quadro.', ve: 'profundidade, quadril, mãos e cabeça' },
      frontal: { nome: 'De frente', dica: 'Celular no chão, em pé, a 1,5 m da sua cabeça.', ve: 'abertura dos cotovelos e equilíbrio dos braços' }
    }
  },
  agachamento: {
    nome: 'Agachamento', alvo: ['quadriceps', 'gluteos'],
    base: { quadriceps: 40, gluteos: 30, lombar: 12, posterior: 5, adutores: 5, abdomen: 8, panturrilha: 0 },
    vistas: {
      lateral: { nome: 'De lado', dica: 'Celular na altura do quadril, a 2–3 m. Pés no quadro.', ve: 'profundidade, tronco e calcanhar' },
      frontal: { nome: 'De frente', dica: 'Celular na altura do quadril, a 2–3 m, de frente.', ve: 'joelhos entrando e corpo pendendo' }
    }
  },
  abdominal: {
    nome: 'Abdominal', alvo: ['abdomen', 'obliquos'],
    base: { abdomen: 55, flexores: 20, obliquos: 12, pescoco: 5, lombar: 8 },
    vistas: {
      lateral: { nome: 'De lado', dica: 'Celular no chão, deitado, a 2 m. Cabeça aos pés no quadro.', ve: 'altura da subida, pescoço e pés' },
      frontal: { nome: 'De frente', dica: 'Celular no chão, em pé, a 2 m dos seus pés.', ve: 'se o tronco gira ou puxa de um lado' }
    }
  }
};

const I = { nose: 0, lEar: 7, rEar: 8, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28, lHeel: 29, rHeel: 30, lFoot: 31, rFoot: 32 };
const LADO = {
  l: { S: 11, E: 13, W: 15, H: 23, K: 25, A: 27, Hl: 29, F: 31, Ear: 7 },
  r: { S: 12, E: 14, W: 16, H: 24, K: 26, A: 28, Hl: 30, F: 32, Ear: 8 }
};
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
const med = a => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : NaN; };
const r0 = x => Math.round(x);

function suaviza(s, k = 2) {
  return s.map((x, i) => {
    if (!Number.isFinite(x)) return NaN;
    let t = 0, n = 0;
    for (let j = i - k; j <= i + k; j++) if (Number.isFinite(s[j])) { t += s[j]; n++; }
    return n ? t / n : NaN;
  });
}

function escolheLado(F) {
  let l = 0, r = 0;
  for (const f of F) if (f?.p) for (const k of ['S', 'E', 'W', 'H', 'K', 'A']) { l += f.p[LADO.l[k]][2]; r += f.p[LADO.r[k]][2]; }
  return l >= r ? 'l' : 'r';
}

// Conta repetições numa série de ângulos. restAlto: true quando a posição de
// descanso tem o ângulo maior (cotovelo/joelho estendido).
function contaReps(s, restAlto, faixaMin) {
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
      if (desc(x)) { out.push({ a: ini, b: ext, c: i }); est = 'd'; ultDesc = i; }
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


const PESO = { ok: 0, info: 0, leve: .6, atencao: 1.5, erro: 2.5 };
// Uma checagem: o que foi medido, se está certo e, se não, como corrigir.
const chk = (chave, nome, status, valor, ideal, o = {}) => ({ chave, nome, status, valor, ideal, titulo: nome, dica: '', detalhe: '', risco: '', musculos: '', reps: [], seg: [], delta: {}, ...o });
const graus = x => Number.isFinite(x) ? Math.round(x) + '°' : '–';
const seg2 = x => Number.isFinite(x) ? x.toFixed(1).replace('.', ',') + ' s' : '–';
function ferramentas(reps) {
  const sel = fn => reps.filter(fn).map(r => r.n);
  const metade = x => x.length > 0 && x.length >= Math.ceil(reps.length / 2);
  return { sel, metade };
}
const elevMundo = f => { const S = mid(w3(f, 11), w3(f, 12)), H = mid(w3(f, 23), w3(f, 24)), v = sub(S, H); return Math.atan2(-v[1], Math.hypot(v[0], v[2])) * D; };

// ---------------------------------------------------------------- Flexão
function flexao(F, vista) {
  const lado = escolheLado(F), J = LADO[lado], lat = vista === 'lateral';
  const cot = suaviza(F.map(f => {
    if (!f?.p) return NaN;
    // ângulo real (3D): de lado, com o cotovelo aberto, o ângulo na imagem quase não muda
    if (lat) return ang(w3(f, J.S), w3(f, J.E), w3(f, J.W));
    return (ang(w3(f, 11), w3(f, 13), w3(f, 15)) + ang(w3(f, 12), w3(f, 14), w3(f, 16))) / 2;
  }));
  const reps = contaReps(cot, true, 20).map((r, n) => {
    const fb = F[r.b];
    const o = { n: n + 1, ...r, t: fb.t, prof: cot[r.b], desc: F[r.b].t - F[r.a].t, sub: F[r.c].t - F[r.b].t };
    o.topo = Math.max(cot[r.a], janelaMax(cot, r.c, r.c + 6));
    o.abre = lat ? aberturaCotovelo(fb, lado) : (aberturaCotovelo(fb, 'l') + aberturaCotovelo(fb, 'r')) / 2;
    if (lat) {
      o.ajoelhado = ang(p2(fb, J.H), p2(fb, J.K), p2(fb, J.A)) < 140;
      const pe = o.ajoelhado ? J.K : J.A;
      let sag = -Infinity, pike = Infinity;
      for (let i = r.a; i <= r.c; i++) {
        const f = F[i]; if (!f?.p) continue;
        const d = desvio(p2(f, J.S), p2(f, pe), p2(f, J.H));
        sag = Math.max(sag, d); pike = Math.min(pike, d);
      }
      o.sag = sag; o.pike = pike;
      const S = p2(fb, J.S), H = p2(fb, J.H), W = p2(fb, J.W), E = p2(fb, J.E);
      o.mao = (W[0] - S[0]) * (Math.sign(S[0] - H[0]) || 1) / (dist(S, E) || 1);
      o.cab = -desvio(H, S, p2(fb, J.Ear)); // negativo = cabeça caindo
    } else {
      o.assim = ang(w3(fb, 11), w3(fb, 13), w3(fb, 15)) - ang(w3(fb, 12), w3(fb, 14), w3(fb, 16));
    }
    return o;
  });
  const { sel, metade } = ferramentas(reps);
  const C = [], notas = [];
  if (reps.length) {
    if (reps.some(r => r.ajoelhado)) notas.push('Flexão com joelhos apoiados: o alinhamento foi medido do ombro ao joelho.');
    const prof = med(reps.map(r => r.prof)), p1 = sel(r => r.prof > 110), p2_ = sel(r => r.prof > 92);
    C.push(metade(p1)
      ? chk('prof', 'Profundidade', 'atencao', graus(prof), '90° ou menos', { titulo: 'Descida curta', dica: 'Desça até o peito ficar a um punho do chão.', detalhe: `O cotovelo só dobra até ${graus(prof)}.`, musculos: 'O peito quase não trabalha; tríceps e ombro fazem o serviço.', risco: 'Baixo risco, mas você perde ganho de peito.', reps: p1, seg: [11, 13, 15, 12, 14, 16], delta: { peito: -12, triceps: 6, ombro: 6 } })
      : metade(p2_) ? chk('prof', 'Profundidade', 'leve', graus(prof), '90° ou menos', { titulo: 'Falta pouco para descer tudo', dica: 'Desça mais 3 a 5 cm.', detalhe: `O cotovelo chega a ${graus(prof)}.`, reps: p2_, seg: [13, 14] })
      : chk('prof', 'Profundidade', 'ok', graus(prof), '90° ou menos'));

    const abre = med(reps.map(r => r.abre)), a1 = sel(r => r.abre > 70), a2 = sel(r => r.abre < 20);
    C.push(metade(a1)
      ? chk('abre', 'Abertura dos cotovelos', 'erro', graus(abre), '30° a 60°', { titulo: 'Cotovelos abertos demais', dica: 'Cotovelos a 45° do corpo, apontando para trás.', detalhe: `Seus braços ficam a ${graus(abre)} do tronco, quase em T.`, musculos: 'O ombro faz o trabalho que era do peito.', risco: 'Desgaste e dor na frente do ombro (manguito rotador).', reps: a1, seg: [11, 13, 12, 14], delta: { ombro: 15, triceps: -10, peito: -3 } })
      : metade(a2) ? chk('abre', 'Abertura dos cotovelos', 'leve', graus(abre), '30° a 60°', { titulo: 'Cotovelos muito colados', dica: 'Abra um pouco: 45° do corpo foca mais no peito.', detalhe: 'Assim a flexão vira mais de tríceps. Tudo bem se for de propósito.', reps: a2, seg: [13, 14], delta: { triceps: 12, peito: -7, ombro: -5 } })
      : chk('abre', 'Abertura dos cotovelos', 'ok', graus(abre), '30° a 60°'));

    const t1 = sel(r => r.topo < 150);
    C.push(metade(t1) ? chk('topo', 'Braços no topo', 'leve', graus(med(reps.map(r => r.topo))), 'estendidos', { titulo: 'Braços não estendem no topo', dica: 'Empurre o chão até os braços ficarem retos.', reps: t1, seg: [13, 14] }) : chk('topo', 'Braços no topo', 'ok', 'estendidos', 'estendidos'));

    if (lat) {
      const sag = Math.max(...reps.map(r => r.sag)), s1 = sel(r => r.sag > .06), k1 = sel(r => r.pike < -.08);
      if (metade(s1) || sag > .1) C.push(chk('quadril', 'Linha do corpo', sag > .1 ? 'erro' : 'atencao', 'quadril baixo', 'reta', { titulo: 'Quadril caindo', dica: 'Contraia glúteos e abdômen: corpo reto como tábua.', detalhe: 'A lombar afunda durante a repetição.', musculos: 'Abdômen desligado; a lombar segura o corpo.', risco: 'Dor lombar com o tempo.', reps: s1.length ? s1 : reps.map(r => r.n), seg: [11, 23, 25, 27, 12, 24, 26, 28], delta: { abdomen: -4, lombar: 8 } }));
      else if (metade(k1)) C.push(chk('quadril', 'Linha do corpo', 'atencao', 'quadril alto', 'reta', { titulo: 'Quadril alto (corpo em V)', dica: 'Abaixe o quadril até alinhar ombro, quadril e pé.', musculos: 'O peso vai para os ombros e sai do peito.', risco: 'Sobrecarga no ombro.', reps: k1, seg: [11, 23, 12, 24], delta: { ombro: 8, peito: -8 } }));
      else C.push(chk('quadril', 'Linha do corpo', 'ok', 'reta', 'reta'));

      const h1 = sel(r => r.mao > .45);
      C.push(metade(h1) ? chk('mao', 'Posição das mãos', 'atencao', 'à frente', 'sob os ombros', { titulo: 'Mãos à frente dos ombros', dica: 'Mãos logo abaixo dos ombros, na linha do meio do peito.', musculos: 'O ombro trabalha mais e o peito menos.', risco: 'Tensão na frente do ombro.', reps: h1, seg: [13, 15, 14, 16], delta: { ombro: 10, peito: -10 } }) : chk('mao', 'Posição das mãos', 'ok', 'sob os ombros', 'sob os ombros'));

      const c1 = sel(r => r.cab < -.12), c2 = sel(r => r.cab > .18);
      C.push(metade(c1) ? chk('cabeca', 'Cabeça', 'leve', 'caindo', 'alinhada', { titulo: 'Cabeça caindo', dica: 'Olhe para o chão um pouco à frente das mãos.', risco: 'Tensão no pescoço.', reps: c1, seg: [7, 8, 11, 12] })
        : metade(c2) ? chk('cabeca', 'Cabeça', 'leve', 'para cima', 'alinhada', { titulo: 'Pescoço esticado para cima', dica: 'Cabeça alinhada com a coluna.', risco: 'Tensão na nuca.', reps: c2, seg: [7, 8, 11, 12] })
        : chk('cabeca', 'Cabeça', 'ok', 'alinhada', 'alinhada'));
    } else {
      const as = med(reps.map(r => r.assim));
      C.push(Math.abs(as) > 15 ? chk('assim', 'Equilíbrio dos braços', 'atencao', graus(Math.abs(as)) + ' de diferença', 'iguais', { titulo: `Braço ${as > 0 ? 'direito' : 'esquerdo'} dobra mais`, dica: 'Desça devagar, dobrando os dois cotovelos igual.', musculos: 'Um lado do peito e do ombro trabalha mais.', risco: 'Desequilíbrio de força.', reps: reps.map(r => r.n), seg: [13, 14] }) : chk('assim', 'Equilíbrio dos braços', 'ok', 'iguais', 'iguais'));
    }
    const d1 = sel(r => r.desc < .45);
    C.push(metade(d1) ? chk('tempo', 'Ritmo da descida', 'leve', seg2(med(reps.map(r => r.desc))), '1 a 2 s', { titulo: 'Descida rápida demais', dica: 'Conte 2 segundos para descer.', risco: 'Impacto em ombros e cotovelos.', reps: d1 }) : chk('tempo', 'Ritmo da descida', 'ok', seg2(med(reps.map(r => r.desc))), '1 a 2 s'));
  }
  return { lado, serie: cot, nomeSerie: 'Cotovelo', reps, C, notas };
}

// ---------------------------------------------------------- Agachamento
function agachamento(F, vista) {
  const lado = escolheLado(F), J = LADO[lado], lat = vista === 'lateral';
  const joe = suaviza(F.map(f => {
    if (!f?.p) return NaN;
    if (lat) return ang(p2(f, J.H), p2(f, J.K), p2(f, J.A));
    return (ang(w3(f, 23), w3(f, 25), w3(f, 27)) + ang(w3(f, 24), w3(f, 26), w3(f, 28))) / 2;
  }));
  const f0 = F.find(f => f?.p);
  const reps = contaReps(joe, true, 30).map((r, n) => {
    const fb = F[r.b], fa = F[r.a]?.p ? F[r.a] : f0;
    const o = { n: n + 1, ...r, t: fb.t, prof: joe[r.b], desc: F[r.b].t - F[r.a].t, sub: F[r.c].t - F[r.b].t, topo: Math.max(joe[r.a], janelaMax(joe, r.c, r.c + 6)) };
    if (lat) {
      const S = p2(fb, J.S), H = p2(fb, J.H), K = p2(fb, J.K), A = p2(fb, J.A), Hl = p2(fb, J.Hl), Ft = p2(fb, J.F);
      o.abaixo = H[1] >= K[1] - (dist(H, K) + dist(K, A)) * .02;
      o.tronco = Math.atan2(Math.abs(S[0] - H[0]), H[1] - S[1]) * D;
      o.canela = Math.atan2(Math.abs(K[0] - A[0]), A[1] - K[1]) * D;
      const pe = dist(Hl, Ft) || 1;
      o.calc = (p2(fa, J.Hl)[1] - Hl[1]) / pe;
      o.joelhoFrente = (K[0] - Ft[0]) * (Math.sign(Ft[0] - Hl[0]) || 1) / pe;
    } else {
      const span = (f, a, b) => Math.abs(f.p[a][0] - f.p[b][0]);
      o.valgo = (span(fb, 25, 26) / (span(fb, 27, 28) || 1)) / ((span(fa, 25, 26) / (span(fa, 27, 28) || 1)) || 1);
      const mh = mid(p2(fb, 23), p2(fb, 24)), ma = mid(p2(fb, 27), p2(fb, 28)), lw = fb.p[23][0] - fb.p[24][0];
      o.desloca = (mh[0] - ma[0]) / (Math.abs(lw) || 1) * Math.sign(lw); // + = para a esquerda da pessoa
    }
    return o;
  });
  const { sel, metade } = ferramentas(reps);
  const C = [], notas = [];
  if (reps.length) {
    const prof = med(reps.map(r => r.prof));
    const raso = sel(r => r.prof > 120 && !r.abaixo), meio = sel(r => r.prof > 100 && !r.abaixo);
    C.push(metade(raso)
      ? chk('prof', 'Profundidade', 'atencao', graus(prof), 'coxa paralela (≈90°)', { titulo: 'Agachamento raso', dica: 'Desça até a coxa ficar paralela ao chão.', detalhe: `O joelho só dobra até ${graus(prof)}.`, musculos: 'Só o quadríceps trabalha; glúteo fica de fora.', risco: 'Baixo risco, pouco resultado.', reps: raso, seg: [23, 25, 27, 24, 26, 28], delta: { gluteos: -15, adutores: -3, posterior: -2 } })
      : metade(meio) ? chk('prof', 'Profundidade', 'leve', graus(prof), 'coxa paralela (≈90°)', { titulo: 'Falta pouco para a paralela', dica: 'Desça mais um pouco com o calcanhar no chão.', reps: meio, seg: [23, 25, 24, 26], delta: { gluteos: -7 } })
      : chk('prof', 'Profundidade', 'ok', graus(prof), 'coxa paralela (≈90°)'));
    if (lat) {
      const tr = med(reps.map(r => r.tronco)), ca = med(reps.map(r => r.canela)), t1 = sel(r => r.tronco > 50 && r.tronco - r.canela > 15);
      C.push(metade(t1) ? chk('tronco', 'Inclinação do tronco', 'atencao', graus(tr), 'parecida com a canela', { titulo: 'Tronco muito inclinado', dica: 'Peito aberto; deixe o joelho ir à frente.', detalhe: `Tronco a ${graus(tr)}, canela a ${graus(ca)}.`, musculos: 'Glúteo e lombar pegam a carga; quadríceps trabalha menos.', risco: 'Com peso, sobrecarrega a lombar.', reps: t1, seg: [11, 23, 12, 24], delta: { gluteos: 10, lombar: 10, quadriceps: -15 } }) : chk('tronco', 'Inclinação do tronco', 'ok', graus(tr), 'parecida com a canela'));
      const c1 = sel(r => r.calc > .25);
      C.push(metade(c1) ? chk('calc', 'Calcanhares', 'atencao', 'saindo do chão', 'no chão', { titulo: 'Calcanhar saindo do chão', dica: 'Peso no meio do pé e no calcanhar.', musculos: 'Quadríceps e joelho absorvem mais carga.', risco: 'Dor na frente do joelho (tendão patelar).', reps: c1, seg: [27, 29, 31, 28, 30, 32], delta: { quadriceps: 8, gluteos: -5, panturrilha: 4 } }) : chk('calc', 'Calcanhares', 'ok', 'no chão', 'no chão'));
      if (metade(sel(r => r.joelhoFrente > .6)) && !metade(c1)) notas.push('O joelho passa da ponta do pé: normal e seguro com o calcanhar no chão.');
    } else {
      const v1 = sel(r => r.valgo < .85);
      C.push(metade(v1) ? chk('valgo', 'Joelhos', 'erro', 'entrando', 'alinhados com os pés', { titulo: 'Joelhos entrando para dentro', dica: 'Empurre os joelhos para fora, na direção dos dedos.', musculos: 'Glúteo médio fraco; o ligamento segura o movimento.', risco: 'Risco de lesão no ligamento (LCA) e na patela.', reps: v1, seg: [23, 25, 27, 24, 26, 28], delta: { quadriceps: 5, gluteos: -8, adutores: 4 } }) : chk('valgo', 'Joelhos', 'ok', 'alinhados', 'alinhados com os pés'));
      const des = med(reps.map(r => r.desloca));
      C.push(Math.abs(des) > .35 ? chk('desloca', 'Equilíbrio', 'atencao', 'pende p/ ' + (des > 0 ? 'esquerda' : 'direita'), 'centro', { titulo: `Corpo pende para a ${des > 0 ? 'esquerda' : 'direita'}`, dica: 'Distribua o peso igual nos dois pés.', musculos: 'Uma perna trabalha mais que a outra.', risco: 'Sobrecarga no quadril e joelho do lado carregado.', reps: reps.map(r => r.n), seg: [23, 24] }) : chk('desloca', 'Equilíbrio', 'ok', 'centralizado', 'centro'));
    }
    const d1 = sel(r => r.desc < .6);
    C.push(metade(d1) ? chk('tempo', 'Ritmo da descida', 'leve', seg2(med(reps.map(r => r.desc))), '2 a 3 s', { titulo: 'Descida rápida demais', dica: 'Desça em 2 a 3 segundos.', risco: 'Impacto no joelho e lombar.', reps: d1 }) : chk('tempo', 'Ritmo da descida', 'ok', seg2(med(reps.map(r => r.desc))), '2 a 3 s'));
    const tp = sel(r => r.topo < 155);
    C.push(metade(tp) ? chk('topo', 'Extensão no topo', 'leve', graus(med(reps.map(r => r.topo))), 'em pé', { titulo: 'Não estende no topo', dica: 'Suba até ficar em pé e contraia o glúteo.', reps: tp, seg: [25, 26] }) : chk('topo', 'Extensão no topo', 'ok', 'completa', 'em pé'));
  }
  return { lado, serie: joe, nomeSerie: 'Joelho', reps, C, notas };
}

// ------------------------------------------------------------ Abdominal
function abdominal(F, vista) {
  const lado = escolheLado(F), J = LADO[lado], lat = vista === 'lateral';
  const elev = suaviza(F.map(f => {
    if (!f?.p) return NaN;
    if (!lat) return elevMundo(f);
    const S = p2(f, J.S), H = p2(f, J.H);
    return Math.atan2(H[1] - S[1], Math.abs(S[0] - H[0])) * D;
  }));
  const reps = contaReps(elev, false, 12).map((r, n) => {
    const fb = F[r.b], fa = F[r.a]?.p ? F[r.a] : fb;
    const o = { n: n + 1, ...r, t: fb.t, prof: elev[r.b], desc: F[r.c].t - F[r.b].t, sub: F[r.b].t - F[r.a].t };
    if (lat) {
      const S = p2(fb, J.S), H = p2(fb, J.H), tronco = dist(S, H) || 1;
      const pesc = f => ang(p2(f, J.H), p2(f, J.S), p2(f, J.Ear));
      o.pescoco = (180 - pesc(fb)) - (180 - pesc(fa));
      o.maoCabeca = dist(p2(fb, J.W), p2(fb, J.Ear)) / tronco < .5;
      o.joelho = ang(p2(fb, J.H), p2(fb, J.K), p2(fb, J.A));
      o.pe = (p2(fa, J.A)[1] - p2(fb, J.A)[1]) / tronco;
    } else {
      const L = w3(fb, 11), Rr = w3(fb, 12);
      o.giro = Math.atan2(L[1] - Rr[1], Math.hypot(L[0] - Rr[0], L[2] - Rr[2])) * D; // + = ombro direito mais alto
    }
    return o;
  });
  const { sel, metade } = ferramentas(reps);
  const C = [], notas = [];
  if (reps.length) {
    const pico = med(reps.map(r => r.prof));
    const tipo = pico > 55 ? 'sit-up (subida completa)' : 'crunch (abdominal curto)';
    notas.push(`Tipo detectado: ${tipo}.`);
    C.push(pico < 15 ? chk('amp', 'Altura da subida', 'leve', graus(pico), '20° a 40° (crunch)', { titulo: 'Subida muito curta', dica: 'Tire as escápulas do chão, aproximando costelas do quadril.', reps: reps.map(r => r.n), seg: [11, 12, 23, 24] }) : chk('amp', 'Altura da subida', 'ok', graus(pico), '20° a 40° (crunch)'));
    if (lat) {
      if (pico > 55) {
        const j1 = sel(r => r.joelho > 140);
        C.push(metade(j1) ? chk('pernas', 'Pernas', 'atencao', 'esticadas', 'joelhos a 90°', { titulo: 'Pernas esticadas na subida', dica: 'Dobre os joelhos, pés apoiados.', musculos: 'Os flexores do quadril puxam o tronco; o abdômen ajuda pouco.', risco: 'Tensão e dor na lombar.', reps: j1, seg: [23, 25, 27, 24, 26, 28], delta: { flexores: 30, abdomen: -15, lombar: 10 } })
          : chk('pernas', 'Subida completa', 'leve', graus(pico), 'até 40°', { titulo: 'Subida completa usa o quadril', dica: 'Para focar no abdômen, suba só até as escápulas saírem do chão.', musculos: 'Flexores do quadril ajudam bastante.', delta: { flexores: 20, abdomen: -15, lombar: 5 } }));
      }
      const n1 = sel(r => r.pescoco > 30), maos = reps.some(r => r.maoCabeca);
      C.push(metade(n1) ? chk('pescoco', 'Pescoço', 'atencao', 'puxado', 'neutro', { titulo: 'Pescoço sendo puxado', dica: 'Espaço de uma laranja entre queixo e peito.', detalhe: maos ? 'As mãos atrás da cabeça estão puxando.' : 'O queixo cola no peito na subida.', musculos: 'O pescoço faz parte do esforço.', risco: 'Dor cervical.', reps: n1, seg: [7, 8, 11, 12], delta: { pescoco: 10 } }) : chk('pescoco', 'Pescoço', 'ok', 'neutro', 'neutro'));
      const p1 = sel(r => r.pe > .08);
      C.push(metade(p1) ? chk('pes', 'Pés', 'atencao', 'saindo do chão', 'apoiados', { titulo: 'Pés saindo do chão', dica: 'Mantenha os pés apoiados.', musculos: 'Os flexores do quadril assumem a subida.', risco: 'Tensão na lombar.', reps: p1, seg: [27, 28, 29, 30], delta: { flexores: 8 } }) : chk('pes', 'Pés', 'ok', 'apoiados', 'apoiados'));
    } else {
      const g = med(reps.map(r => r.giro));
      C.push(Math.abs(g) > 10 ? chk('giro', 'Simetria do tronco', 'atencao', graus(Math.abs(g)) + ' de giro', 'reto', { titulo: `Tronco gira para a ${g > 0 ? 'esquerda' : 'direita'}`, dica: 'Suba reto, com os dois ombros na mesma altura.', musculos: 'Um oblíquo trabalha mais que o outro.', risco: 'Tensão de um lado da lombar.', reps: reps.map(r => r.n), seg: [11, 12], delta: { obliquos: 6, abdomen: -4 } }) : chk('giro', 'Simetria do tronco', 'ok', 'reto', 'reto'));
    }
    const s1 = sel(r => r.sub < .35), d1 = sel(r => r.desc < .35);
    C.push(metade(s1) ? chk('tranco', 'Ritmo da subida', 'atencao', seg2(med(reps.map(r => r.sub))), '1 a 2 s', { titulo: 'Subida com tranco', dica: 'Suba em 1–2 s soltando o ar, segure 1 s.', musculos: 'O impulso faz o trabalho, não o abdômen.', risco: 'Irrita lombar e pescoço.', reps: s1, seg: [11, 12, 23, 24], delta: { abdomen: -8, flexores: 8 } }) : chk('tranco', 'Ritmo da subida', 'ok', seg2(med(reps.map(r => r.sub))), '1 a 2 s'));
    C.push(metade(d1) ? chk('tempo', 'Ritmo da descida', 'leve', seg2(med(reps.map(r => r.desc))), '2 s', { titulo: 'Descida sem controle', dica: 'Desça devagar, vértebra por vértebra.', reps: d1 }) : chk('tempo', 'Ritmo da descida', 'ok', seg2(med(reps.map(r => r.desc))), '2 s'));
  }
  return { lado, serie: elev, nomeSerie: 'Tronco', reps, C, notas };
}

// Checagens que a câmera de frente mede melhor que a de lado.
const MELHOR_DE_FRENTE = new Set(['abre', 'assim', 'valgo', 'desloca', 'giro']);

// Analisa um ou dois vídeos e junta o resultado.
// V: { lateral?: quadros, frontal?: quadros }
export function analisa(ex, V) {
  const E = EXERCICIOS[ex];
  const fn = ex === 'flexao' ? flexao : ex === 'agachamento' ? agachamento : abdominal;
  const por = {};
  for (const v of ['lateral', 'frontal']) if (V[v]?.length) {
    por[v] = fn(V[v], v);
    por[v].cobertura = V[v].filter(f => f?.p).length / V[v].length;
  }
  const vs = Object.keys(por);
  const princ = por.lateral?.reps.length ? 'lateral' : por.frontal?.reps.length ? 'frontal' : vs[0];
  const chaves = [];
  for (const v of vs) for (const c of por[v].C) if (!chaves.includes(c.chave)) chaves.push(c.chave);
  const checks = chaves.map(k => {
    const deL = por.lateral?.C.find(c => c.chave === k), deF = por.frontal?.C.find(c => c.chave === k);
    const c = (MELHOR_DE_FRENTE.has(k) ? deF || deL : deL || deF);
    return { ...c, vista: c === deF ? 'frontal' : 'lateral' };
  });
  const m = { ...E.base };
  for (const c of checks) for (const [k, d] of Object.entries(c.delta)) m[k] = (m[k] || 0) + d;
  const tot = Object.values(m).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  const musculos = Object.entries(m).map(([id, v]) => {
    const pct = Math.round(Math.max(0, v) / tot * 100), base = Math.round(E.base[id] / Object.values(E.base).reduce((a, b) => a + b, 0) * 100);
    const alvo = E.alvo.includes(id);
    return { id, nome: MUSC[id], pct, base, alvo, estado: alvo ? (pct < base - 4 ? 'pouco' : 'alvo') : (pct > base + 4 ? 'demais' : 'normal') };
  }).filter(x => x.pct > 0 || x.alvo).sort((a, b) => b.pct - a.pct);
  const ordem = { erro: 0, atencao: 1, leve: 2, ok: 3, info: 4 };
  checks.sort((a, b) => ordem[a.status] - ordem[b.status]);
  const P = por[princ];
  for (const c of checks) {
    const R = por[c.vista];
    const rp = R.reps.find(x => c.reps.includes(x.n));
    c.t = rp ? rp.t : null; c.i = rp ? rp.b : null;
  }
  let nota = 10;
  for (const c of checks) nota -= PESO[c.status] || 0;
  const nReps = Math.max(...vs.map(v => por[v].reps.length), 0);
  return {
    ex, vistas: vs, princ, por, checks, musculos,
    reps: P ? P.reps : [], serie: P ? P.serie : [], nomeSerie: P ? P.nomeSerie : '',
    notas: [...new Set(vs.flatMap(v => por[v].notas))],
    nReps, nota: nReps ? Math.max(0, Math.round(nota * 10) / 10) : null
  };
}

// Ângulo principal de um único quadro (para mostrar ao vivo na câmera).
export function anguloAoVivo(ex, vista, f) {
  const r = (ex === 'flexao' ? flexao : ex === 'agachamento' ? agachamento : abdominal)([f], vista);
  return r.serie[0];
}
export function contaAoVivo(ex, vista, F) {
  return (ex === 'flexao' ? flexao : ex === 'agachamento' ? agachamento : abdominal)(F, vista).reps.length;
}

// Neurofit: motor de análise biomecânica.
// Recebe os quadros com os pontos do corpo (MediaPipe Pose) e devolve
// repetições, medidas, erros, acertos e uma estimativa de músculos.

export const EXERCICIOS = {
  flexao: {
    nome: 'Flexão',
    vistas: {
      lateral: {
        nome: 'De lado',
        rec: true,
        por: 'De lado a câmera vê a profundidade da descida, o alinhamento do quadril, a posição das mãos e da cabeça.',
        passos: [
          'Celular deitado no chão ou num apoio baixo (altura de 20 a 40 cm), na horizontal.',
          'Fique de lado para a câmera, a 2 ou 3 metros, com o corpo inteiro no quadro: da cabeça aos pés.',
          'O braço mais perto da câmera deve ficar visível; nada na frente do corpo.',
          'Faça de 5 a 10 repetições no seu ritmo normal.'
        ]
      },
      frontal: {
        nome: 'De frente',
        por: 'De frente dá para ver melhor quanto os cotovelos abrem e se um lado desce mais que o outro.',
        passos: [
          'Celular no chão, de pé (vertical), a 1,5 ou 2 metros da sua cabeça.',
          'A câmera olha para o topo da sua cabeça: mãos, ombros e cotovelos precisam aparecer.',
          'Faça de 5 a 10 repetições.'
        ]
      }
    }
  },
  agachamento: {
    nome: 'Agachamento',
    vistas: {
      lateral: {
        nome: 'De lado',
        rec: true,
        por: 'De lado a câmera mede a profundidade, a inclinação do tronco e se o calcanhar sai do chão.',
        passos: [
          'Celular na altura do quadril (apoiado numa caixa ou banco), na vertical.',
          'Fique de lado para a câmera, a 2 ou 3 metros, com o corpo inteiro e os pés no quadro.',
          'Use roupa que deixe ver o joelho e o quadril, se possível.',
          'Faça de 5 a 10 repetições.'
        ]
      },
      frontal: {
        nome: 'De frente',
        por: 'De frente dá para ver se os joelhos entram para dentro e se o corpo pende para um lado.',
        passos: [
          'Celular na altura do quadril, na vertical, a 2 ou 3 metros, de frente para você.',
          'Corpo inteiro no quadro, com os dois pés visíveis.',
          'Faça de 5 a 10 repetições.'
        ]
      }
    }
  },
  abdominal: {
    nome: 'Abdominal',
    vistas: {
      lateral: {
        nome: 'De lado',
        rec: true,
        por: 'De lado a câmera mede quanto o tronco sobe, a posição do pescoço, das pernas e se há tranco.',
        passos: [
          'Celular deitado no chão ou num apoio baixo, na horizontal.',
          'Deite de lado para a câmera, a 2 metros, com o corpo inteiro no quadro: cabeça, quadril e pés.',
          'Faça de 8 a 12 repetições no seu ritmo normal.'
        ]
      }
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

const item = (sev, titulo, detalhe, musculo, risco, correcao, reps, seg) => ({ sev, titulo, detalhe, musculo, risco, correcao, reps, seg });
const PESO = { alto: 2.5, medio: 1.5, baixo: .6, info: 0 };

function fechaMusculos(m) {
  const t = Object.values(m).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  return Object.entries(m).map(([nome, v]) => ({ nome, pct: Math.round(Math.max(0, v) / t * 100) })).sort((a, b) => b.pct - a.pct);
}

// ---------------------------------------------------------------- Flexão
function flexao(F, vista) {
  const lado = escolheLado(F), J = LADO[lado];
  const cot = suaviza(F.map(f => {
    if (!f?.p) return NaN;
    // ângulo real (3D) do cotovelo: de lado, com o cotovelo aberto, o ângulo
    // na imagem quase não muda, por isso usamos os pontos do mundo.
    if (vista === 'lateral') return ang(w3(f, J.S), w3(f, J.E), w3(f, J.W));
    return (ang(w3(f, 11), w3(f, 13), w3(f, 15)) + ang(w3(f, 12), w3(f, 14), w3(f, 16))) / 2;
  }));
  const R = contaReps(cot, true, 20);
  const reps = R.map((r, n) => {
    const fb = F[r.b];
    const o = { n: n + 1, ...r, t: fb.t, prof: cot[r.b], desc: F[r.b].t - F[r.a].t, sub: F[r.c].t - F[r.b].t };
    o.topo = Math.max(cot[r.a], janelaMax(cot, r.c, r.c + 6));
    o.abre = vista === 'lateral' ? aberturaCotovelo(fb, lado) : (aberturaCotovelo(fb, 'l') + aberturaCotovelo(fb, 'r')) / 2;
    if (vista === 'lateral') {
      const joelho = ang(p2(fb, J.H), p2(fb, J.K), p2(fb, J.A));
      o.ajoelhado = joelho < 140;
      const pe = o.ajoelhado ? J.K : J.A;
      let sag = -Infinity, pike = Infinity;
      for (let i = r.a; i <= r.c; i++) {
        const f = F[i]; if (!f?.p) continue;
        const d = desvio(p2(f, J.S), p2(f, pe), p2(f, J.H));
        sag = Math.max(sag, d); pike = Math.min(pike, d);
      }
      o.sag = sag; o.pike = pike;
      const S = p2(fb, J.S), H = p2(fb, J.H), W = p2(fb, J.W), E = p2(fb, J.E);
      const dirCab = Math.sign(S[0] - H[0]) || 1;
      o.mao = (W[0] - S[0]) * dirCab / (dist(S, E) || 1);
      o.cab = -desvio(H, S, p2(fb, J.Ear)); // negativo = cabeça caindo
    } else {
      const fl = ang(w3(fb, 11), w3(fb, 13), w3(fb, 15)), fr = ang(w3(fb, 12), w3(fb, 14), w3(fb, 16));
      o.assim = fl - fr;
    }
    return o;
  });

  const erros = [], acertos = [], notas = [];
  const m = { 'Peito (peitoral)': 45, 'Tríceps': 25, 'Ombro (deltoide anterior)': 20, 'Core (abdômen)': 10 };
  const sel = fn => reps.filter(fn).map(r => r.n);
  const metade = x => x.length && x.length >= Math.ceil(reps.length / 2);

  if (!reps.length) return { lado, serie: cot, nomeSerie: 'Ângulo do cotovelo', reps, erros, acertos, notas: ['Não consegui contar repetições. Confira se o corpo inteiro aparece e se a câmera está parada.'], musculos: fechaMusculos(m), nota: null };

  if (reps.some(r => r.ajoelhado)) notas.push('Flexão com joelhos apoiados detectada: o alinhamento foi medido do ombro até o joelho.');

  const abre = med(reps.map(r => r.abre));
  const a1 = sel(r => r.abre > 70);
  if (metade(a1)) {
    erros.push(item('alto', `Cotovelos muito abertos (cerca de ${r0(abre)}°)`,
      `No fundo da flexão seus braços ficam a cerca de ${r0(abre)}° do tronco, perto de formar um T. O ideal fica entre 30° e 60°.`,
      'O ombro (deltoide anterior) assume boa parte da carga e o peito trabalha menos do que deveria.',
      'Com o tempo isso comprime a parte da frente do ombro (impacto subacromial) e pode inflamar o manguito rotador.',
      'Pense em "parafusar" as mãos no chão girando-as para fora, sem tirá-las do lugar. Os cotovelos apontam para trás, a uns 45° do corpo: visto de cima, o corpo forma uma seta, não um T.',
      a1, [11, 13, 12, 14]));
    m['Ombro (deltoide anterior)'] += 15; m['Tríceps'] -= 10;
  } else if (metade(sel(r => r.abre < 20))) {
    notas.push(`Cotovelos bem colados ao corpo (cerca de ${r0(abre)}°): a flexão fica mais voltada para o tríceps. Tudo bem se for intencional.`);
    m['Tríceps'] += 12; m['Peito (peitoral)'] -= 7; m['Ombro (deltoide anterior)'] -= 5;
  } else acertos.push(`Cotovelos num ângulo seguro em relação ao tronco (cerca de ${r0(abre)}°).`);

  const prof = med(reps.map(r => r.prof));
  const p1 = sel(r => r.prof > 110);
  if (metade(p1)) {
    erros.push(item('medio', 'Descida incompleta',
      `Na maioria das repetições o cotovelo só dobra até cerca de ${r0(prof)}°. Numa flexão completa ele chega a 90° ou menos.`,
      'O peito quase não trabalha na parte alongada do movimento; tríceps e ombro fazem a maior parte numa faixa curta.',
      'Baixo risco de lesão, mas você perde boa parte do ganho de força e de massa do peito.',
      'Desça até o peito ficar a um punho do chão. Se não conseguir com qualidade, apoie as mãos num banco ou faça com os joelhos no chão.',
      p1, [11, 13, 15, 12, 14, 16]));
    m['Peito (peitoral)'] -= 12; m['Tríceps'] += 6; m['Ombro (deltoide anterior)'] += 6;
  } else acertos.push(`Boa amplitude: o cotovelo chega a cerca de ${r0(prof)}° no fundo.`);

  const t1 = sel(r => r.topo < 150);
  if (metade(t1)) erros.push(item('baixo', 'Braços não estendem no topo',
    'No alto do movimento o cotovelo não chega a ficar estendido.', 'O tríceps perde a parte final do trabalho.', 'Sem risco relevante.',
    'Termine cada repetição empurrando o chão até os braços ficarem retos, sem travar com força o cotovelo.', t1, [13, 14]));

  if (vista === 'lateral') {
    const s1 = sel(r => r.sag > .06);
    const sag = Math.max(...reps.map(r => r.sag));
    if (metade(s1) || sag > .1) {
      erros.push(item(sag > .1 ? 'alto' : 'medio', 'Quadril caindo (lombar afundando)',
        'Durante a repetição o quadril fica abaixo da linha entre ombro e pé: a lombar afunda.',
        'O abdômen e os glúteos não estão segurando o corpo; a lombar fica pendurada.',
        'Hiperextensão da lombar repetida pode gerar dor nas costas.',
        'Antes de descer, contraia glúteos e abdômen como numa prancha e mantenha as costelas "fechadas". Corpo reto como uma tábua do começo ao fim.',
        s1.length ? s1 : reps.map(r => r.n), [11, 23, 25, 27, 12, 24, 26, 28]));
      m['Core (abdômen)'] -= 4;
    }
    const k1 = sel(r => r.pike < -.08);
    if (metade(k1)) {
      erros.push(item('medio', 'Quadril alto demais (corpo em V)',
        'O quadril sobe acima da linha do corpo durante a repetição.',
        'O peso vai para os ombros e sai do peito; a flexão fica mais fácil e menos eficiente.',
        'Sobrecarga no ombro com o tempo.',
        'Abaixe o quadril até o corpo formar uma linha reta da cabeça aos pés e contraia o abdômen.',
        k1, [11, 23, 12, 24]));
      m['Ombro (deltoide anterior)'] += 8; m['Peito (peitoral)'] -= 8;
    }
    if (!erros.some(e => e.titulo.startsWith('Quadril'))) acertos.push('Corpo alinhado: o quadril acompanha a linha de ombros e pés.');

    const mao = med(reps.map(r => r.mao));
    const h1 = sel(r => r.mao > .45);
    if (metade(h1)) {
      erros.push(item('medio', 'Mãos muito à frente dos ombros',
        'No fundo da flexão as mãos ficam bem à frente da linha dos ombros.',
        'O ombro trabalha mais e o peito menos.',
        'Aumenta a tensão na frente do ombro.',
        'Posicione as mãos logo abaixo dos ombros ou um pouco abaixo, na altura do meio do peito.',
        h1, [11, 13, 15, 12, 14, 16]));
      m['Ombro (deltoide anterior)'] += 10; m['Peito (peitoral)'] -= 10;
    } else if (Number.isFinite(mao)) acertos.push('Mãos bem posicionadas em relação aos ombros.');

    const c1 = sel(r => r.cab < -.12), c2 = sel(r => r.cab > .18);
    if (metade(c1)) erros.push(item('baixo', 'Cabeça caindo',
      'A cabeça desce antes do peito, saindo do alinhamento com o tronco.', 'O pescoço fica pendurado.', 'Tensão no pescoço.',
      'Olhe para o chão um pouco à frente das mãos e mantenha o queixo levemente recolhido.', c1, [7, 8, 11, 12]));
    else if (metade(c2)) erros.push(item('baixo', 'Pescoço esticado para cima',
      'Você olha para frente durante a repetição, dobrando o pescoço para trás.', '', 'Tensão na nuca.',
      'Deixe a cabeça alinhada com a coluna, olhando para o chão um pouco à frente das mãos.', c2, [7, 8, 11, 12]));
  } else {
    const as = med(reps.map(r => r.assim));
    if (Math.abs(as) > 15) erros.push(item('medio', `Um braço dobra mais que o outro`,
      `O cotovelo ${as > 0 ? 'direito' : 'esquerdo'} dobra cerca de ${r0(Math.abs(as))}° a mais no fundo: o corpo pende para esse lado.`,
      'Um lado do peito e do ombro trabalha mais que o outro.', 'Desequilíbrio de força com o tempo.',
      'Desça mais devagar, olhando para que os dois cotovelos dobrem igual. Confira se as mãos estão à mesma distância do corpo.',
      reps.map(r => r.n), [13, 14]));
  }

  const d1 = sel(r => r.desc < .45);
  if (metade(d1)) erros.push(item('baixo', 'Descida rápida demais',
    'Você desce em menos de meio segundo, praticamente deixando o corpo cair.', 'O músculo perde tempo sob tensão.',
    'Impacto nos ombros e cotovelos no fundo.', 'Conte 2 segundos para descer e 1 para subir.', d1, []));

  return { lado, serie: cot, nomeSerie: 'Ângulo do cotovelo', reps, erros, acertos, notas, musculos: fechaMusculos(m) };
}

// ---------------------------------------------------------- Agachamento
function agachamento(F, vista) {
  const lado = escolheLado(F), J = LADO[lado];
  const joe = suaviza(F.map(f => {
    if (!f?.p) return NaN;
    if (vista === 'lateral') return ang(p2(f, J.H), p2(f, J.K), p2(f, J.A));
    return (ang(w3(f, 23), w3(f, 25), w3(f, 27)) + ang(w3(f, 24), w3(f, 26), w3(f, 28))) / 2;
  }));
  const R = contaReps(joe, true, 30);
  // posição de descanso: primeiros quadros válidos
  const f0 = F.find(f => f?.p);
  const reps = R.map((r, n) => {
    const fb = F[r.b];
    const o = { n: n + 1, ...r, t: fb.t, prof: joe[r.b], desc: F[r.b].t - F[r.a].t, sub: F[r.c].t - F[r.b].t, topo: Math.max(joe[r.a], janelaMax(joe, r.c, r.c + 6)) };
    const fa = F[r.a]?.p ? F[r.a] : f0;
    if (vista === 'lateral') {
      const S = p2(fb, J.S), H = p2(fb, J.H), K = p2(fb, J.K), A = p2(fb, J.A), Hl = p2(fb, J.Hl), Ft = p2(fb, J.F);
      const perna = dist(H, K) + dist(K, A);
      o.abaixo = H[1] >= K[1] - perna * .02;
      o.tronco = Math.atan2(Math.abs(S[0] - H[0]), H[1] - S[1]) * D;
      o.canela = Math.atan2(Math.abs(K[0] - A[0]), A[1] - K[1]) * D;
      const pe = dist(Hl, Ft) || 1;
      o.calc = (p2(fa, J.Hl)[1] - Hl[1]) / pe;
      const frente = Math.sign(Ft[0] - Hl[0]) || 1;
      o.joelhoFrente = (K[0] - Ft[0]) * frente / pe;
    } else {
      const kS = Math.abs(fb.p[25][0] - fb.p[26][0]), aS = Math.abs(fb.p[27][0] - fb.p[28][0]) || 1;
      const kS0 = Math.abs(fa.p[25][0] - fa.p[26][0]), aS0 = Math.abs(fa.p[27][0] - fa.p[28][0]) || 1;
      o.valgo = (kS / aS) / ((kS0 / aS0) || 1);
      const mh = mid(p2(fb, 23), p2(fb, 24)), ma = mid(p2(fb, 27), p2(fb, 28));
      const lw = fb.p[23][0] - fb.p[24][0];
      o.desloca = (mh[0] - ma[0]) / (Math.abs(lw) || 1) * Math.sign(lw); // + = para a esquerda da pessoa
    }
    return o;
  });

  const erros = [], acertos = [], notas = [];
  const m = { 'Quadríceps (coxa da frente)': 40, 'Glúteos': 30, 'Lombar (eretores da coluna)': 12, 'Posterior e adutores': 10, 'Core (abdômen)': 8 };
  const sel = fn => reps.filter(fn).map(r => r.n);
  const metade = x => x.length && x.length >= Math.ceil(reps.length / 2);
  if (!reps.length) return { lado, serie: joe, nomeSerie: 'Ângulo do joelho', reps, erros, acertos, notas: ['Não consegui contar repetições. Confira se o corpo inteiro, com os pés, aparece e se a câmera está parada.'], musculos: fechaMusculos(m) };

  const prof = med(reps.map(r => r.prof));
  const raso = sel(r => r.prof > 120 && !r.abaixo), meio = sel(r => r.prof > 100 && r.prof <= 120 && !r.abaixo);
  if (metade(raso)) {
    erros.push(item('medio', 'Agachamento muito raso',
      `O joelho só dobra até cerca de ${r0(prof)}°: o quadril fica bem acima da linha do joelho.`,
      'Quase só o quadríceps trabalha, numa faixa curta; glúteos ficam de fora.', 'Baixo risco, mas pouco resultado para pernas e glúteos.',
      'Desça até a coxa ficar paralela ao chão (quadril na altura do joelho) ou abaixo, se tiver mobilidade. Um banco atrás de você ajuda a achar a altura.',
      raso, [23, 25, 27, 24, 26, 28]));
    m['Glúteos'] -= 15; m['Posterior e adutores'] -= 5;
  } else if (metade([...raso, ...meio])) {
    erros.push(item('baixo', 'Agachamento um pouco acima da paralela',
      `No fundo o joelho fica em cerca de ${r0(prof)}°: falta um pouco para a coxa ficar paralela ao chão.`,
      'Glúteos e adutores trabalham menos do que poderiam.', 'Sem risco relevante.',
      'Desça mais um pouco, mantendo o calcanhar no chão e o tronco firme.', [...raso, ...meio], [23, 25, 24, 26]));
    m['Glúteos'] -= 7;
  } else acertos.push(`Boa profundidade: o joelho chega a cerca de ${r0(prof)}° no fundo.`);

  if (vista === 'lateral') {
    const tr = med(reps.map(r => r.tronco)), ca = med(reps.map(r => r.canela));
    const t1 = sel(r => r.tronco > 50 && r.tronco - r.canela > 15);
    if (metade(t1)) {
      erros.push(item('medio', `Tronco muito inclinado à frente (cerca de ${r0(tr)}°)`,
        `No fundo o tronco inclina cerca de ${r0(tr)}° em relação à vertical, bem mais que a canela (${r0(ca)}°). O agachamento vira um "bom-dia".`,
        'Glúteos e lombar assumem a carga; o quadríceps trabalha menos.',
        'Com peso, aumenta muito o esforço na lombar.',
        'Peito aberto e olhar à frente. Pense em "sentar entre os calcanhares", deixando o joelho ir à frente. Se faltar mobilidade de tornozelo, use um calço sob o calcanhar.',
        t1, [11, 23, 12, 24]));
      m['Glúteos'] += 10; m['Lombar (eretores da coluna)'] += 10; m['Quadríceps (coxa da frente)'] -= 15;
    } else acertos.push(`Tronco equilibrado: inclinação de cerca de ${r0(tr)}°, acompanhando a canela.`);

    const c1 = sel(r => r.calc > .25);
    if (metade(c1)) {
      erros.push(item('medio', 'Calcanhar saindo do chão',
        'No fundo do agachamento o calcanhar sobe e o peso vai para a ponta do pé.',
        'O quadríceps e o joelho absorvem mais carga; você perde equilíbrio e força de glúteo.',
        'Sobrecarga na frente do joelho (tendão patelar).',
        'Mantenha o peso no meio do pé e no calcanhar ("três pontos": calcanhar, base do dedão e do dedinho). Trabalhe a mobilidade de tornozelo.',
        c1, [27, 29, 31, 28, 30, 32]));
      m['Quadríceps (coxa da frente)'] += 8; m['Glúteos'] -= 5;
    } else acertos.push('Calcanhares firmes no chão.');

    if (metade(sel(r => r.joelhoFrente > .6)) && !metade(c1))
      notas.push('O joelho passa da ponta do pé no fundo. Isso é normal e seguro quando o calcanhar continua no chão.');
  } else {
    const v1 = sel(r => r.valgo < .85);
    if (metade(v1)) {
      erros.push(item('alto', 'Joelhos entrando para dentro',
        'Na descida os joelhos se aproximam um do outro, em vez de seguir a direção dos pés (valgo dinâmico).',
        'Glúteo médio está fraco ou desligado; os ligamentos do joelho seguram o movimento.',
        'É um dos principais fatores de risco para lesão de ligamento (LCA) e dor na patela.',
        'Empurre os joelhos para fora, na direção dos dedos do pé, como se quisesse "abrir o chão" com os pés. Uma mini band acima dos joelhos ajuda a treinar isso.',
        v1, [23, 25, 27, 24, 26, 28]));
      m['Quadríceps (coxa da frente)'] += 5; m['Glúteos'] -= 8;
    } else acertos.push('Joelhos alinhados com os pés.');
    const des = med(reps.map(r => r.desloca));
    if (Math.abs(des) > .35) erros.push(item('medio', `Corpo pende para a ${des > 0 ? 'esquerda' : 'direita'}`,
      `No fundo do movimento o quadril desloca para a sua ${des > 0 ? 'esquerda' : 'direita'}: uma perna carrega mais peso.`,
      'Uma perna trabalha mais que a outra.', 'Desequilíbrio e sobrecarga no quadril e joelho do lado mais carregado.',
      'Use um espelho ou filme de frente; distribua o peso igual nos dois pés. Agachamento búlgaro unilateral ajuda a igualar os lados.',
      reps.map(r => r.n), [23, 24]));
  }

  const d1 = sel(r => r.desc < .6);
  if (metade(d1)) erros.push(item('baixo', 'Descida rápida demais',
    'Você desce em menos de 0,6 segundo, "caindo" no agachamento.', 'Menos controle e tempo sob tensão.',
    'Com peso, o impacto no fundo sobrecarrega joelhos e lombar.', 'Desça em 2 a 3 segundos, controlando, e suba com força.', d1, []));
  const tp = sel(r => r.topo < 155);
  if (metade(tp)) erros.push(item('baixo', 'Não estende totalmente no topo',
    'Entre as repetições o joelho não chega a estender.', 'Os glúteos não terminam a contração.', 'Sem risco relevante.',
    'Suba até ficar em pé, contraindo os glúteos no final.', tp, [25, 26]));

  return { lado, serie: joe, nomeSerie: 'Ângulo do joelho', reps, erros, acertos, notas, musculos: fechaMusculos(m) };
}

// ------------------------------------------------------------ Abdominal
function abdominal(F) {
  const lado = escolheLado(F), J = LADO[lado];
  const elev = suaviza(F.map(f => {
    if (!f?.p) return NaN;
    const S = p2(f, J.S), H = p2(f, J.H);
    return Math.atan2(H[1] - S[1], Math.abs(S[0] - H[0])) * D;
  }));
  const R = contaReps(elev, false, 12);
  const reps = R.map((r, n) => {
    const fb = F[r.b], fa = F[r.a]?.p ? F[r.a] : fb;
    const S = p2(fb, J.S), H = p2(fb, J.H), E = p2(fb, J.Ear), W = p2(fb, J.W);
    const tronco = dist(S, H) || 1;
    const pesc = f => { const s = p2(f, J.S); return ang(p2(f, J.H), s, p2(f, J.Ear)); };
    return {
      n: n + 1, ...r, t: fb.t, prof: elev[r.b], desc: F[r.c].t - F[r.b].t, sub: F[r.b].t - F[r.a].t,
      pescoco: (180 - pesc(fb)) - (180 - pesc(fa)),
      maoCabeca: dist(W, E) / tronco < .5,
      joelho: ang(p2(fb, J.H), p2(fb, J.K), p2(fb, J.A)),
      pe: (p2(fa, J.A)[1] - p2(fb, J.A)[1]) / tronco
    };
  });
  const erros = [], acertos = [], notas = [];
  const m = { 'Reto abdominal': 55, 'Flexores do quadril (iliopsoas)': 20, 'Oblíquos': 12, 'Pescoço': 5, 'Lombar': 8 };
  const sel = fn => reps.filter(fn).map(r => r.n);
  const metade = x => x.length && x.length >= Math.ceil(reps.length / 2);
  if (!reps.length) return { lado, serie: elev, nomeSerie: 'Elevação do tronco', reps, erros, acertos, notas: ['Não consegui contar repetições. Confira se cabeça, quadril e pés aparecem e se a câmera está parada.'], musculos: fechaMusculos(m) };

  const pico = med(reps.map(r => r.prof));
  const tipo = pico > 55 ? 'sit-up (subida completa)' : 'crunch (abdominal curto)';
  notas.push(`Tipo detectado: ${tipo}. O tronco sobe até cerca de ${r0(pico)}° do chão.`);
  if (pico < 15) erros.push(item('baixo', 'Amplitude muito pequena',
    `O tronco sobe só cerca de ${r0(pico)}°: as escápulas mal saem do chão.`, 'O abdômen faz pouca contração.', 'Sem risco relevante.',
    'Enrole a coluna até as escápulas saírem do chão, como se aproximasse as costelas do quadril.', reps.map(r => r.n), [11, 12, 23, 24]));
  else acertos.push(`Amplitude adequada para ${tipo}.`);

  if (pico > 55) {
    m['Flexores do quadril (iliopsoas)'] += 20; m['Reto abdominal'] -= 15; m['Lombar'] += 5;
    const j1 = sel(r => r.joelho > 140);
    if (metade(j1)) {
      erros.push(item('medio', 'Pernas esticadas na subida completa',
        'Você sobe até sentar com as pernas quase retas.', 'Os flexores do quadril puxam o tronco e o abdômen vira coadjuvante.',
        'O iliopsoas puxa a lombar para frente: tensão e dor lombar com o tempo.',
        'Dobre os joelhos (pés apoiados, joelhos a uns 90°) ou troque para o crunch, subindo só até as escápulas saírem do chão.', j1, [23, 25, 27, 24, 26, 28]));
      m['Flexores do quadril (iliopsoas)'] += 10; m['Lombar'] += 5;
    } else notas.push('Na subida completa os flexores do quadril ajudam bastante; para focar no abdômen, prefira o crunch.');
  }

  const n1 = sel(r => r.pescoco > 30);
  if (metade(n1)) {
    const maos = reps.some(r => r.maoCabeca);
    erros.push(item('medio', 'Pescoço sendo puxado (queixo no peito)',
      `O pescoço dobra bem mais que o tronco na subida${maos ? ', com as mãos atrás da cabeça puxando' : ''}.`,
      'Os músculos do pescoço fazem parte do esforço.', 'Dor e tensão cervical.',
      'Imagine uma laranja entre o queixo e o peito e mantenha esse espaço. As mãos só encostam nas orelhas, sem puxar; ou cruze os braços no peito.',
      n1, [7, 8, 11, 12]));
    m['Pescoço'] += 10;
  } else acertos.push('Pescoço alinhado com o tronco.');

  const p1 = sel(r => r.pe > .08);
  if (metade(p1)) {
    erros.push(item('medio', 'Pés saindo do chão',
      'Os pés sobem durante a repetição: as pernas fazem contrapeso para levantar o tronco.', 'Os flexores do quadril assumem a subida.',
      'Mais tensão na lombar.', 'Mantenha os pés apoiados; se não conseguir subir sem tirá-los, faça o crunch (amplitude menor).', p1, [27, 28, 29, 30]));
    m['Flexores do quadril (iliopsoas)'] += 8;
  }

  const s1 = sel(r => r.sub < .35);
  if (metade(s1)) {
    erros.push(item('medio', 'Subida com tranco (impulso)',
      'O tronco sobe em menos de 0,35 segundo: você usa o impulso, não a força do abdômen.', 'O abdômen trabalha pouco; braços e quadril ajudam no arranco.',
      'Trancos repetidos irritam a lombar e o pescoço.', 'Suba em 1 a 2 segundos soltando o ar, segure 1 segundo no alto e desça em 2 segundos.', s1, [11, 12, 23, 24]));
    m['Reto abdominal'] -= 8; m['Flexores do quadril (iliopsoas)'] += 8;
  }
  const d1 = sel(r => r.desc < .35);
  if (metade(d1)) erros.push(item('baixo', 'Descida sem controle',
    'Você deixa o tronco cair de volta no chão.', 'Perde metade do trabalho do abdômen (a fase excêntrica).', 'Impacto da cabeça e coluna no chão.',
    'Desça devagar, vértebra por vértebra, em cerca de 2 segundos.', d1, []));
  if (!metade(s1) && !metade(d1)) acertos.push('Ritmo controlado, sem trancos.');

  return { lado, serie: elev, nomeSerie: 'Elevação do tronco', reps, erros, acertos, notas, musculos: fechaMusculos(m) };
}

export function analisa(ex, vista, F) {
  const r = ex === 'flexao' ? flexao(F, vista) : ex === 'agachamento' ? agachamento(F, vista) : abdominal(F);
  let nota = 10;
  for (const e of r.erros) nota -= PESO[e.sev] || 0;
  r.nota = r.reps.length ? Math.max(0, Math.round(nota * 10) / 10) : null;
  const ordem = { alto: 0, medio: 1, baixo: 2 };
  r.erros.sort((a, b) => ordem[a.sev] - ordem[b.sev]);
  // momento mais representativo de cada erro: o fundo da primeira repetição marcada
  for (const e of r.erros) { const rp = r.reps.find(x => e.reps.includes(x.n)); e.t = rp ? rp.t : null; e.i = rp ? rp.b : null; }
  const det = F.filter(f => f?.p).length;
  r.cobertura = F.length ? det / F.length : 0;
  return r;
}

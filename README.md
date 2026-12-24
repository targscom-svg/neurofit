# Neurofit

App web (para celular) que analisa a postura em exercícios: flexão, agachamento, abdominal e rosca direta.

- Câmera ao vivo com o esqueleto desenhado em tempo real (MediaPipe Pose, roda no próprio celular).
- Depois de gravar, o vídeo é relido com o modelo mais preciso (pose "heavy").
- Os pontos do corpo são limpos antes da análise: troca de lado esquerdo/direito, pontos que pulam e falhas curtas são corrigidos.
- Conta repetições, mede ângulos e mostra primeiro o que arrumar, com a foto do momento do erro.
- Boneco de músculos, comparação animada (correto x você) e histórico de evolução.
- Perfil com peso e altura (fica só no celular) para IMC e calorias.

Arquivos principais:
- `index.html`: telas e estilos
- `app.js`: câmera, leitura dos vídeos, telas, perfil e histórico
- `pontos.js`: limpeza dos pontos do corpo e detecção de vista (de lado / de frente)
- `analise.js`: regras de biomecânica de cada exercício
- `corpo.js`: boneco de músculos e animação

Modelos de pose: `vendor/pose-modelo.txt` (full, em base64) e `vendor/pose-heavy-1.bin` + `vendor/pose-heavy-2.bin` (heavy, dividido em 2 partes de até 16 MB).

Para usar a câmera o site precisa estar em HTTPS (ex.: GitHub Pages).

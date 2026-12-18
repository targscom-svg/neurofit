# Neurofit

App web (para celular) que analisa a postura em exercícios: flexão, agachamento e abdominal.

- Câmera ao vivo com o esqueleto desenhado em tempo real (MediaPipe Pose, roda no próprio celular).
- Conta repetições, mede ângulos e aponta erros, riscos de lesão, músculos mais usados e correções.
- Também aceita vídeos da galeria.

Arquivos principais: `index.html` (telas), `app.js` (câmera, vídeo e telas), `analise.js` (regras de biomecânica de cada exercício).
O modelo de pose fica em `vendor/pose-modelo.txt` (base64).

Para usar a câmera o site precisa estar em HTTPS (ex.: GitHub Pages).

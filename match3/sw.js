// Keeps this game alone on the device. Written by sw.build.js: run `npm run offline`.
const CACHE = 'pocket-games/match3';
const HOME = '../';
const FILES = {
  'frames.js': 'PXMHgIh2ow2pfJ+9RUirhuW8ZH5YVceGwmIkEJeoqrI=',
  'match3/audio.js': 'nzfAtRR/AFfjA6Ol1koj43Ajpp4Cj0wwsleTsQE8idQ=',
  'match3/board.js': '0tvvYu5KbqAy/qiJLgseEknexc3r8rDHzN/ISqeCXM0=',
  'match3/engine.js': 'BVBqRMgeHmpjqypIaXr338TG5vP8A/qCpnkFVMiujx0=',
  'match3/fx.js': 'iIzJnHVAxYUXphR6q7KON1pH3d2rGuWDoQ7Yfh2d91k=',
  'match3/icon-180.png': 'F9yiLIAgKmwJUxsYuJrxkaqbLy5NJKaGYXT5TZbjMNE=',
  'match3/icon-192.png': 'SpyHnKAzS2uB+YRymfTlud7TWXnsbLMOyE25sjNRH4s=',
  'match3/icon-512.png': 'r6QJiuoEVJs01k+iDlErUtIquzW4uNM4p53NPuYFjn8=',
  'match3/icon.svg': 'UZC7PUXK8ftNCX2d9/q2CvYxm6JreO1iClWtNSXym4I=',
  'match3/index.html': 'ITPtjWp+8FB3cYULoCh7CKKWCmMqnER4DyBAbhEkbVQ=',
  'match3/levels.js': 'OpuklHCErxC4SXuyT9+N3wtqb1P2po2X++FswVIUGVY=',
  'match3/manifest.webmanifest': 'O2ENkQOedS4760iwD2ddwsvh/QxdWn8gM53qdayAbgE=',
  'match3/shapes.js': 'Ho+Ypzzw3TyKqetA7jSTzreLBROCMDlCjQ5BQGEjnak=',
  'match3/storage.js': '1onxRZ5KGpuDuuOM7Bhdmpdov31H2mbPMc3JUtN3EFs=',
  'match3/style.css': 'y1cnHtx4U8ewcdiYRi8Z+cckBmrb5m30Timf1oSCwFk=',
  'match3/ui.js': 'VoRWz8YCK2A4BQElGWnb+3nKRwZblp1SnKmm8JzX/ec=',
  'offline.js': 'q/IK9m3LNEinIGOUeapGrqvptrQeTJjVPSPVm0jleoc=',
};
importScripts('../worker.js');

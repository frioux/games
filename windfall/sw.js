// Keeps this game alone on the device. Written by sw.build.js: run `npm run offline`.
const CACHE = 'pocket-games/windfall';
const HOME = '../';
const FILES = {
  'frames.js': 'PXMHgIh2ow2pfJ+9RUirhuW8ZH5YVceGwmIkEJeoqrI=',
  'offline.js': 'q/IK9m3LNEinIGOUeapGrqvptrQeTJjVPSPVm0jleoc=',
  'windfall/arms.js': 'plF6blSCL4PjDeFH5ImoFKiY5xGPjK+fEn0ccDFtYhw=',
  'windfall/art.js': 'QSIhbKJAs6hUP4MrHblzcdBcwMWGH4wCZb0Yjxe/1D8=',
  'windfall/audio.js': 'TOE4dDq5lJVJOOfWSaHS4SDzCl90LpOD4xqlKpPq1Ic=',
  'windfall/bot.js': 'PPFqF8UDY9JKga77Owuj/cFmUro7K767L9TfIBPaqng=',
  'windfall/brush.js': 'ciGjCevaLnWqu2I1W6B7vlWU567Mf3ku5skhgCwaUvM=',
  'windfall/common.js': 'Ypn+mQ2nNe5XdCXqO+8fVL7/UQnTL/HmkUmUpbui6DQ=',
  'windfall/content.js': '3E+9uKreDtVsTu1FbxWT7V9CxMAuc1KqnhnShQGta0Q=',
  'windfall/creatures.js': 'Dlvn3ARrjSCMKbZl9/34fpLVK2pHlqzPpZcgowiXGxs=',
  'windfall/engine.js': 'GAhMAc3roXPgQpquD0WfwpNP5lA03Rt5iEKzp9D/WTI=',
  'windfall/foes.js': 'zLGYlDqOkisURM2eVLz5rTatj9KI5MKNQnGST6eYu7U=',
  'windfall/fx.js': 'c3jUES0EGXYDwDkuL1M8oebJ/mD57hhJKaKtHSqcWTE=',
  'windfall/gen.js': 'a5ryPVCq/8PjIMXxtoBSV0w2iIFOkDmJmFWUAAv+5u8=',
  'windfall/hero.js': '6xQaQotw+9FXh+0z10Pv+xoesNv3LM4vIWZTuqaMQ2U=',
  'windfall/icon-180.png': '2p92JiDHke57CgivDrv66UOAr4ye8qJ8EUOXrZUjq3U=',
  'windfall/icon-192.png': 'a97fg1Nuk8qThp7h1tFr/6vLzuNTu7ZrMojPdc5DfRE=',
  'windfall/icon-512.png': 'WbCISYoaRl3FmL8r0xnTb0uASeDj9zpR3e9DlpaJdNI=',
  'windfall/icon.svg': 'EAbX5Luw5l1xNkh3PQhNwVwtSFSpnRNwUrXsNzjnKrE=',
  'windfall/index.html': 'VSdqyGNqkGRJM2N1OV/ANFapSezoZ0GCe+Ygzfwwims=',
  'windfall/manifest.webmanifest': 'v/F/Ke96KFyLasQ1SgedIfCGXdGg/yv6+yeXuL/PKO8=',
  'windfall/storage.js': '/4PmFTkrwDbkwllO6pap9ISURZ/FW5VpbTAOAWI3Zew=',
  'windfall/style.css': 'vUQxt77Avkhy/ePK/dK6ii4jVgUlnBPsqHQfH05TDXI=',
  'windfall/terrain.js': '26F6azEKYR5/swrng0C2JK+m7XRN1gkguZ2R0j0T+Io=',
  'windfall/ui.js': '6QWtlnk9Zqwqdfr+7dcJKyWbbNQwtuX2dgrCzbkpS28=',
  'windfall/view.js': 'wP5YQ8Sh8NRHMBSYh6Ep/4jrlFm507q+mtFIfQF42Ws=',
};
importScripts('../worker.js');

// Keeps this game alone on the device. Written by sw.build.js: run `npm run offline`.
const CACHE = 'pocket-games/glimmer';
const HOME = '../';
const FILES = {
  'frames.js': 'PXMHgIh2ow2pfJ+9RUirhuW8ZH5YVceGwmIkEJeoqrI=',
  'glimmer/audio.js': 'LoOEps+ArtMVm6egG1tv9XPKHixShWjXXceYXBJyQ5U=',
  'glimmer/engine.js': 'wuPBpV4b5rZm/uEXGJNuYHALrCBBKrYhaJlVQD+lULM=',
  'glimmer/icon-180.png': 'lDV4ROsGYq2koWCUMMxxrjPVLpmA3z/aLRi9JyXQq0s=',
  'glimmer/icon-192.png': 'fo56w519n0XefwrpbdDYkpQFtvnxinyYkHUnJ3zNnuM=',
  'glimmer/icon-512.png': 'yBHg/zn4hnIO+Wc3bz8rkbys9BqRg7a6S6OnmomwewU=',
  'glimmer/icon.svg': 'PEXW89qFw5nRURMwyufxkl6nDN7P6IB0qP4YFfVGuds=',
  'glimmer/index.html': 'yyew6xmx41fRYluMH9npH93BPjGsdu8USHA2L9T0VEQ=',
  'glimmer/manifest.webmanifest': 'JSGKkTii/8pX4xmwoc0hUZgjHE6+YLixVqpgpfuy3nw=',
  'glimmer/storage.js': 'RaDGv+WZgSUslsSbLKePGIz3wpccumfm0lRIStJo1dI=',
  'glimmer/style.css': 'sPDzvTWGOvv+SfXpmHb5NT3L5TViEPaWGKj7KvugHpc=',
  'glimmer/ui.js': '+PaTiGBVTTK2CWhSM5ZQAsmGRNNcFyLYbmLj7xSl/aU=',
  'glimmer/view.js': 'yqTBlbnqg0wshaTvB71Zqnfac6PcPrH+6XrknmwXUHQ=',
  'offline.js': 'q/IK9m3LNEinIGOUeapGrqvptrQeTJjVPSPVm0jleoc=',
};
importScripts('../worker.js');

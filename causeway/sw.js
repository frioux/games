// Keeps this game alone on the device. Written by sw.build.js: run `npm run offline`.
const CACHE = 'pocket-games/causeway';
const HOME = '../';
const FILES = {
  'causeway/art.js': 'DLSGK+daaWxW0mat6STmSz0CiXDU1BlMuOe2Ff2Kp50=',
  'causeway/audio.js': 'n7RN2Ofq0qIQzf+zDHJs/c3HDDscVFo6yK8h2qxDrX8=',
  'causeway/content.js': 'vGJVPKvJcg75kh/NOKGszgLOC0aVgvkhbRDRC0qbX4U=',
  'causeway/engine.js': 'm/AGDRhrzG5ZTgy9W3w6/9GMgToyL1cXD7J99IT8k3w=',
  'causeway/glow.js': 'A1Hsu6jWvoPQU4i5yssDzcBx13GnaIxvaKDEoOoXp34=',
  'causeway/icon-180.png': '4/dewlfdEtc+Zq7RmhqwgTMN0dt8opd2dVld8YPDBC4=',
  'causeway/icon-192.png': 'c0IqgNBQel5WykPTB8WguUY/Kcp6CTdsRBnd5rtFyzQ=',
  'causeway/icon-512.png': 'CV5qbn/zPId9G1BzDlR6zqg8CcNvtE3UFURoOqZ/P+c=',
  'causeway/icon.svg': 'ZrwxH3C9eNSI0bWLKh/R4vZSMFmfRaks4dETn54EXiA=',
  'causeway/index.html': '7bWzOXTK3/xEzyconelSYaV1tXZ20Na+0517ege4skI=',
  'causeway/manifest.webmanifest': 'Vos/kpNkyO6vOX9PIUccPAtUQ8Y6etjr493R6bewfDU=',
  'causeway/pilot.js': 'r0Jr6MeMhYXz6ZW8xTwvNBQvEcM8XbUNgoa0HSufslI=',
  'causeway/pixels/atlas.json': 'gZv/Ry8dLWff8FZRIWp3F0fFmkBGVsnthe9bfFQnfx0=',
  'causeway/pixels/atlas.png': '4psixj3S6ZJ7cJFE0mHNpIOmA9j77eQqfu3AsfE0szk=',
  'causeway/pixels/causeway-bold.woff': 'RWpS+NSaXRbYtZ98rS+bVljOONDL2skOFQG8HQYIBTQ=',
  'causeway/pixels/causeway-regular.woff': 'anEVniuDbj+WurCFW1anWzJUG3SUuddVyJuyhc7V8+4=',
  'causeway/pixels/normals.png': 'F+dzY7brYYZMcdO/L1byI6GNc32hlKsHt5n7gp2tFQU=',
  'causeway/storage.js': 'cwr+usshVV1J41OUhQ3QAi1U7z9NMd6mmCRSzMN2Tbs=',
  'causeway/style.css': 'VtK9UvdQwJCgHBNti3noQlESFgH6Fsez56chKK54iJY=',
  'causeway/ui.js': '1Ok17E7tn/+nryoYtK7HtPRVsQC8NtGohX1tP8ylF/A=',
  'causeway/view.js': '0DAuxssGI8jn8EvdrXyUCXp0s+n26kHFDTVanZ+H9mc=',
  'frames.js': 'PXMHgIh2ow2pfJ+9RUirhuW8ZH5YVceGwmIkEJeoqrI=',
  'offline.js': 'q/IK9m3LNEinIGOUeapGrqvptrQeTJjVPSPVm0jleoc=',
};
importScripts('../worker.js');

import type { TtsCharacterGender } from '../../core/tts-types';

// Normalized outlines fit both the stage and a floating portrait without fetching an asset.
const heads = {
  female: '50,4 41,5 34,9 30,17 30,32 28,43 22,53 29,51 22,59 31,57 28,62 20,66 15,75 10,100 90,100 85,75 80,66 72,62 69,57 78,59 71,51 78,53 72,43 70,32 70,17 66,9 59,5',
  male: '50,5 46,5.4 42,6.6 39,8.5 36.5,11 35,14 34,18 34,23 35,27 33,26 34,32 37,34 40,41 41,46 35,51 13,58 5,65 0,100 100,100 95,65 87,58 65,51 59,46 60,41 63,34 66,32 67,26 65,27 66,23 66,18 65,14 63.5,11 61,8.5 58,6.6 54,5.4',
  neutral: '50,6 43,7 37,11 34,16 33,23 35,33 38,38 42,42 42,48 37,52 17,60 11,68 6,100 94,100 89,68 83,60 63,52 58,48 58,42 62,38 65,33 67,23 66,16 63,11 57,7',
};

export function silhouette(gender?: TtsCharacterGender): string {
  const kind = gender === 'male' || gender === 'female' ? gender : 'neutral';
  const shape = heads[kind].split(' ').map(pair => pair.replace(',', '% ') + '%').join(',');
  return `<i data-omni-sil="${kind}" style="position:absolute;inset:0;opacity:.75;pointer-events:none"><span style="position:absolute;inset:0;background:#000;clip-path:polygon(${shape})"></span></i>`;
}

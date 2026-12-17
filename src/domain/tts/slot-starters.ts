import { type KindSlot, type SlotGender, type SlotAge, type SlotMood, SLOT_AGE_NAME, SLOT_MOOD_NAME } from './default-slots';
import type { IrodoriStarter } from './irodori-starter';
import { qwen3StarterCaption } from './qwen3-starter';

const ageJa = { child: '小学生くらいの', young: '二十歳前後の若い', middle: '五十歳前後の中年の', elder: '七十歳前後の年配の' };
const manner = {
  plain: ['차분함', '落ち着いた自然な声。無理のない速さで、はっきりと穏やかに話す。'],
  bright: ['밝은', '明るくよく通る声。弾むようなリズムで元気よく話す。'],
  timid: ['소심한', '内気で繊細な細い声。小さな声でためらいがちに、言葉の間を少し空けて話す。'],
  cool: ['쿨함', '涼しげな少し低めの声。抑揚を抑え、淡々と短く言い切る。'],
  sly: ['장난기 있는', 'いたずらっぽい軽い声。含み笑いを交え、語尾を少し上げてからかうように話す。'],
  rough: ['거친 목소리', '少しかすれた力強い声。ぶっきらぼうで歯切れよく、強い口調で話す。'],
} as const;

export function slotStarter(slot: KindSlot, engine: 'irodori' | 'qwen3'): IrodoriStarter {
  const [gender, age, mood] = slot.split('.') as [SlotGender, SlotAge, SlotMood];
  const female = gender === 'female', child = age === 'child';
  const who = child ? (female ? '女の子' : '男の子') : (female ? '女性' : '男性');
  const stem = `${female ? 'f' : 'm'}-${age}-${mood}`;
  return {
    id: `omni-48-${stem}`, gender,
    name: `${female ? '여' : '남'} ${SLOT_AGE_NAME[age]} · ${SLOT_MOOD_NAME[mood]}`,
    tags: [child ? '어린이' : SLOT_AGE_NAME[age], manner[mood][0]],
    caption: engine === 'irodori' ? `${ageJa[age]}${who}の${manner[mood][1]}` : qwen3StarterCaption({ id: `omni-${stem}`, gender }),
  };
}

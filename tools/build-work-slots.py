"""python tools/build-work-slots.py directory-containing-general.csv-and-outfit-slots.json"""
import csv, json, sys, gzip, base64
from pathlib import Path
src = Path(sys.argv[1])
outfit = json.loads((src/'outfit-slots.json').read_text(encoding='utf-8-sig'))
assert len(outfit)==10363
# Unknown tags from unrestricted post metadata must never become appearance by default.
general = {}
with (src/'general.csv').open(encoding='utf-8-sig') as f:
    for row in csv.DictReader(f):
        tag, group, kind = row['tag'].replace('_',' '),row['category_l1'],row['category_l2']
        slot = None
        if group=='头发' and kind!='头发状态':
            slot='hair_color' if kind=='发色' else 'hair_style'
        if group=='眼睛' and kind in ('瞳色','瞳孔'):
            slot='eye_color' if kind=='瞳色' else 'face'
        if group=='身体' and kind in ('耳朵','翅膀','尾巴','角','人外','肤色','身材','痣','伤疤','皮肤'):
            slot='appearance'
        if group=='饰品' or (group=='物品' and kind in ('武器','剑','刀','枪','包')):
            slot='accessories'
        if group=='服装' and kind not in ('服装状态','内衣'):
            slot={'裙子':'bottoms','裤子':'bottoms','鞋袜':'shoes','手套':'hands','领带':'accessories'}.get(kind,'attire')
        if slot and tag not in outfit: general[tag]=slot
        if group in ('背景','动作','表情','画师','画风','构图','人数','作品','cosplay') and tag not in outfit:
            general.pop(tag,None)
assert len(general)>5000
data=json.dumps({**general,**outfit},ensure_ascii=False,separators=(',',':'),sort_keys=True).encode()
encoded=base64.b64encode(gzip.compress(data,mtime=0)).decode()
dest=Path('src/domain/character/work-slots.json')
dest.write_text(json.dumps(dict(source='StoryAura/Danbooru-Dataset-csv',license=(src/'LICENSE').read_text(encoding='utf-8'),slots=encoded),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('outfit',len(outfit),'additional',len(general),'bytes',dest.stat().st_size)

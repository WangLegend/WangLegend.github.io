from pathlib import Path
from PIL import Image, ImageOps
import json, shutil

root=Path(__file__).resolve().parents[1]
source=Path(r'C:\Users\Wang\Desktop\个站素材')
names={'春':'spring','夏':'summer','秋':'autumn','冬':'winter'}
manifest={}
for cn,world in names.items():
    dest=root/'public'/'media'/world
    dest.mkdir(parents=True,exist_ok=True)
    pics=[]
    for i,p in enumerate(sorted((source/'图'/cn).glob('*'))):
        if p.suffix.lower() not in ('.png','.jpg','.jpeg','.webp'): continue
        im=ImageOps.exif_transpose(Image.open(p)).convert('RGB')
        im.thumbnail((2400,1800),Image.Resampling.LANCZOS)
        target=dest/(f'image-{len(pics)+1}.webp')
        im.save(target,'WEBP',quality=88)
        pics.append({'src':f'/media/{world}/{target.name}','width':im.width,'height':im.height,'original':p.name})
    music=[]
    audio=source/'音频'/cn
    if audio.exists():
        for p in sorted(audio.glob('*.mp3')):
            target=dest/(f'track-{len(music)+1}.mp3')
            shutil.copy2(p,target)
            music.append({'src':f'/media/{world}/{target.name}','title':p.stem})
    caption=''
    txt=source/'图'/cn/(cn+'.txt')
    if txt.exists(): caption=txt.read_text(encoding='utf-8-sig').strip()
    manifest[world]={'images':pics,'music':music,'caption':caption}
(root/'public'/'media.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({w:{'pictures':len(m['images']),'tracks':len(m['music'])} for w,m in manifest.items()},ensure_ascii=False))

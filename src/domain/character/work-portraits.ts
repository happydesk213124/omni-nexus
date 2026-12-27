export type PortraitRank = {people:number; framing:number; score:number};

// Character tags can include background cameos even when the artist marked the foreground solo.
export function portraitRank(tags:string[],otherNames:number,score:unknown):PortraitRank{
  let girls=0,boys=0;
  for(const tag of tags){
    const count=/^(\d+|multiple)\+?(girls?|boys?)$/.exec(tag);
    if(!count)continue;
    const n=count[1]==='multiple'?2:Number(count[1]);
    if(count[2].startsWith('girl'))girls=Math.max(girls,n);
    else boys=Math.max(boys,n);
  }
  const people=Math.max(1+otherNames,girls+boys);
  const framing=!tags.includes('solo')?0:tags.includes('cowboy_shot')?3:tags.includes('upper_body')?2:1;
  return {people,framing,score:Number(score)||0};
}

export function comparePortraits(a:PortraitRank,b:PortraitRank){
  return a.people-b.people||b.framing-a.framing||b.score-a.score;
}

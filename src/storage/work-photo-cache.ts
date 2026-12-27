import type { WorkSite } from './work-local';

const MB=1024*1024;
export function photoCacheMB(value:unknown){
  const n=typeof value==='string'&&value.trim()?Number(value):value;
  return typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(500,Math.floor(n))):50;
}

// Keep compressed previews for this plugin session. The views own and revoke
// their object URLs, so this cache never keeps decoded images or DOM nodes alive.
class WorkPhotoCache {
  private photos=new Map<string,Blob>();
  private bytes=0;
  private limit=photoCacheMB(undefined)*MB;
  private generation=0;

  get count(){return this.photos.size;}
  get usedMB(){return this.bytes/MB;}
  clear(){
    this.generation++;
    this.photos.clear();
    this.bytes=0;
  }
  resize(mb:number){
    this.limit=photoCacheMB(mb)*MB;
    if(!this.limit)this.clear();
    else this.trim();
  }
  private trim(){
    for(const [key,photo] of this.photos){
      if(this.bytes<=this.limit)break;
      this.photos.delete(key);
      this.bytes-=photo.size;
    }
  }
  async read(site:WorkSite,tag:string,load:()=>Promise<Blob|null>){
    const key=site+':'+tag;
    const cached=this.photos.get(key);
    if(cached){
      this.photos.delete(key);
      this.photos.set(key,cached);
      return cached;
    }
    if(!this.limit)return load();
    const generation=this.generation;
    const photo=await load();
    // Don't repopulate a cleared cache with a late response.
    if(photo?.size&&photo.size<=this.limit&&generation===this.generation&&!this.photos.has(key)){
      this.photos.set(key,photo);
      this.bytes+=photo.size;
      this.trim();
    }
    return photo;
  }
}
export const workPhotos=new WorkPhotoCache();

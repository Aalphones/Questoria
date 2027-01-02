import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { WorldRelease } from '../models/content.types';
import { MUSIC_RECORDING_MAX_BYTES, MUSIC_RECORDING_MIME } from './music-session';

export interface ArchivedMusic extends WorldRelease {
  readonly id:string;
  readonly title:string;
  readonly created_at:string;
}
export interface MusicArchive {
  readonly music:readonly ArchivedMusic[];
  readonly limit:number;
}
export interface MusicRecording {
  readonly worldId:string;
  readonly releaseId:string;
  readonly title:string;
  readonly blob:Blob;
}
@Service()
export class MusicArchiveService {
  private readonly http=inject(HttpClient);
  private path(profile:number):string{return '/api/profiles/'+profile+'/music';}
  list(profile:number){return this.http.get<MusicArchive>(this.path(profile));}
  async save(profile:number, recording:MusicRecording):Promise<ArchivedMusic>{
    const title=recording.title.trim(),blob=recording.blob;
    if(!title||Array.from(title).length>120||!blob.size||blob.size>MUSIC_RECORDING_MAX_BYTES||blob.type!==MUSIC_RECORDING_MIME)throw new Error('Ungültige Aufnahme');
    const encoded=await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(new Error('Aufnahme konnte nicht gelesen werden.'));
      reader.onload=()=>typeof reader.result==='string'?resolve(reader.result.split(',')[1]):reject(new Error('Ungültige Aufnahme.'));
      reader.readAsDataURL(blob);
    });
    const body={world_id:recording.worldId,release_id:recording.releaseId,title,audio:encoded};
    return (await firstValueFrom(this.http.post<{music:ArchivedMusic}>(this.path(profile),body))).music;
  }
  remove(profile:number,id:string):Promise<unknown>{
    return firstValueFrom(this.http.delete(this.path(profile)+'/'+encodeURIComponent(id)));
  }
  audio(profile:number,id:string):string{return this.path(profile)+'/'+encodeURIComponent(id)+'/audio';}
}

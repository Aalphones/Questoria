import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { WorldRelease } from '../models/content.types';
import { firstValueFrom } from 'rxjs';

export interface ArchivedArtwork extends WorldRelease {
  readonly id: string;
  readonly work_id: string;
  readonly title: string;
  readonly frame_index: number;
  readonly frame_count: number;
  readonly width: number;
  readonly height: number;
  readonly created_at: string;
}
export interface ArtworkArchive {
  readonly artworks: readonly ArchivedArtwork[];
  readonly limit: number;
}
export interface ArtworkSnapshot extends WorldRelease {
  readonly work_id: string;
  readonly title: string;
  readonly frame_index: number;
  readonly frame_count: number;
  readonly png: string;
}

@Service()
export class ArtworkArchiveService {
  private readonly http=inject(HttpClient);
  private path(profile:number):string{return '/api/profiles/'+profile+'/artworks';}
  list(profile:number){return this.http.get<ArtworkArchive>(this.path(profile));}
  save(profile:number, snapshot:ArtworkSnapshot):Promise<unknown>{
    return firstValueFrom(this.http.post(this.path(profile),snapshot));
  }
  remove(profile:number,id:string):Promise<unknown>{
    return firstValueFrom(this.http.delete(this.path(profile)+'/'+encodeURIComponent(id)));
  }
  image(profile:number,id:string):string{return this.path(profile)+'/'+encodeURIComponent(id)+'/image';}
}

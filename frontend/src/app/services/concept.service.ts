import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';

import type {
  Concept,
  ConceptFile,
  ConceptInput,
  ConceptSummary,
  OldConceptVersion,
} from '../models/document.types';
import { ContentService } from './content.service';

const CONCEPTS_URL = '/api/concepts';

@Injectable({ providedIn: 'root' })
export class ConceptService {
  private readonly http = inject(HttpClient);
  private readonly content = inject(ContentService);

  /** Umschalter „Alle Nutzer“ des Betreibers, bleibt beim Hin- und Zurückgehen erhalten. */
  readonly showsAll = signal(false);

  list(isAll: boolean): Observable<ConceptSummary[]> {
    const params: Record<string, string> = isAll ? { all: '1' } : {};

    return this.http
      .get<{ concepts: ConceptSummary[] }>(CONCEPTS_URL, { params })
      .pipe(map(({ concepts }: { concepts: ConceptSummary[] }) => concepts));
  }

  get(id: string): Observable<Concept> {
    return this.unwrap(this.http.get<{ concept: Concept }>(this.url(id)));
  }

  version(id: string, version: number): Observable<OldConceptVersion> {
    return this.http
      .get<{ version: OldConceptVersion }>(`${this.url(id)}/versions/${version}`)
      .pipe(map((response: { version: OldConceptVersion }) => response.version));
  }

  create(input: ConceptInput): Observable<Concept> {
    return this.unwrap(this.http.post<{ concept: Concept }>(CONCEPTS_URL, input));
  }

  update(id: string, expectedVersion: number, input: ConceptInput): Observable<Concept> {
    const body = { ...input, expected_version: expectedVersion };

    return this.unwrap(this.http.put<{ concept: Concept }>(this.url(id), body));
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(this.url(id));
  }

  addFile(id: string, file: File): Observable<ConceptFile> {
    return this.http
      .put<{ file: ConceptFile }>(`${this.url(id)}/files`, file, { params: { name: file.name } })
      .pipe(map((response: { file: ConceptFile }) => response.file));
  }

  deleteFile(id: string, fileId: string): Observable<void> {
    return this.http.delete<void>(this.fileUrl(id, fileId));
  }

  fileUrl(id: string, fileId: string): string {
    return `${this.url(id)}/files/${encodeURIComponent(fileId)}`;
  }

  /** Titel der Welten im Katalog. Unveröffentlichte fehlen dort, die Liste lädt trotzdem. */
  worldTitles(): Observable<ReadonlyMap<string, string>> {
    return this.content.getInstalledThemes().pipe(
      map(({ installed_themes }) => new Map(installed_themes.map((theme) => [theme.world_id, theme.title]))),
      catchError(() => of(new Map<string, string>())),
    );
  }

  private url(id: string): string {
    return `${CONCEPTS_URL}/${encodeURIComponent(id)}`;
  }

  private unwrap(request: Observable<{ concept: Concept }>): Observable<Concept> {
    return request.pipe(map(({ concept }: { concept: Concept }) => concept));
  }
}

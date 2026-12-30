// Server error context is useful, but never echo arbitrary text, identifiers, URLs,
// prompt fragments or local paths into the worker log/job failure reason.
const codes = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const fields = new Set('arguments files job_id upload_id metadata role mime bytes sha256 asset_id asset_ids roles tags origin license prompt_ref sprite_base content_base64 idempotency_key width height output_size result input label'.split(' '));
const hints = {
  invalid_upload:'Upload neu vorbereiten.',
  expired_upload:'Upload neu vorbereiten.',
  incomplete_upload:'Upload erneut übertragen.',
  RATE_LIMITED:'Später erneut zustellen.',
  invalid_image_size:'Beauftragte Zielgröße prüfen.',
  invalid_size:'Dateigröße prüfen.',
  hash_mismatch:'Datei-Prüfsumme prüfen.',
  invalid_metadata:'Medienmetadaten prüfen.',
  not_found:'Auftragsberechtigung und Ziel prüfen.',
  lease_expired:'Auftrag erneut übernehmen.',
  INVALID_ARGUMENT:'Pflichtfelder und Feldtypen prüfen.',
};
export class ToolError extends Error {
  constructor(tool, data = {}) {
    data = data && typeof data === 'object' ? data : {};
    const code = typeof data.code === 'string' && codes.test(data.code) ? data.code : 'tool_failed';
    super(code);
    this.name = 'ToolError';
    this.code = code;
    this.tool = typeof tool === 'string' && codes.test(tool) ? tool : 'unknown_tool';
    const parts = typeof data.path === 'string' && data.path.length <= 160 && data.path.startsWith('/') ? data.path.slice(1).split('/') : [];
    this.path = parts.length && parts.every(p=>fields.has(p)||/^\d{1,2}$/.test(p)) ? '/'+parts.join('/') : '';
    // Only fixed translations; server hints can contain untrusted private values.
    this.hint = hints[code] ?? (data.hint ? 'Eingaben und Berechtigungen prüfen.' : '');
  }
  describe() { return [this.tool,this.code,this.path,this.hint].filter(Boolean).join(' ').slice(0,240); }
}
export function checkedToolData(name,response) {
  const data = response.structuredContent;
  if(response.isError || !data?.ok) throw new ToolError(name,data);
  return data;
}
export function checkedBatch(name,data) {
  if (!Array.isArray(data.items)) throw new ToolError(name,{code:'invalid_response'});
  const failed = data.items.find(x=>!x.ok);
  if (failed) throw new ToolError(name,failed);
  return data.items;
}

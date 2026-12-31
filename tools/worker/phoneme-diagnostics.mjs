// Only fixed, versioned diagnostics cross the worker/backend boundary. Arbitrary
// stderr may contain dependency warnings, personal paths or sensitive tokens.
const qa = new Set(['qa_sample_rate','qa_empty','qa_nonfinite','qa_raw_duration','qa_silent','qa_too_short','qa_too_long','qa_weak_peak','qa_clipping','qa_weak_rms','qa_interrupted','qa_unsteady']);
const runtime = new Set(['runtime_sox_missing','runtime_sox_failed','runtime_dependency_numpy','runtime_dependency_qwen_tts','runtime_dependency_torch','runtime_dependency_soundfile','runtime_dependency_huggingface_hub','runtime_dependency_import','runtime_cuda_oom','runtime_model_unavailable','runtime_synthesis_failed','runtime_signal_failed','runtime_write_failed']);
export function phonemeFailure(error) {
  const lines=String(error?.stderr??'').split(/\r?\n/);
  const sentinels=lines.filter(line=>line.startsWith('QUESTORIA_PHONEME_DIAG_V1:'));
  const reason=sentinels.length===1 ? /^QUESTORIA_PHONEME_DIAG_V1:([a-z0-9_]+)$/.exec(sentinels[0])?.[1] : undefined;
  if(error?.code===3&&qa.has(reason))return {code:'phoneme_candidate_qa',reason};
  if(error?.code===4&&runtime.has(reason))return {code:'phoneme_runtime',reason};
  if(error?.code==='ENOENT')return {code:'phoneme_runtime',reason:'runtime_python_missing'};
  if(error?.killed||error?.code==='ETIMEDOUT')return {code:'phoneme_runtime',reason:'runtime_process_interrupted'};
  return {code:'phoneme_runtime',reason:'runtime_diagnostic_missing'};
}

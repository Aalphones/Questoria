import assert from 'node:assert/strict';
import { phonemeFailure } from './phoneme-diagnostics.mjs';
const marker='QUESTORIA_PHONEME_DIAG_V1:';
const warning='SoX not found, please install SoX. C:\\Users\\private\\token=secret';
assert.deepEqual(phonemeFailure({code:3,stderr:warning+'\r\n'+marker+'qa_too_short\r\n'}),{code:'phoneme_candidate_qa',reason:'qa_too_short'});
assert.deepEqual(phonemeFailure({code:4,stderr:warning+'\n'+marker+'runtime_synthesis_failed\n'}),{code:'phoneme_runtime',reason:'runtime_synthesis_failed'});
assert.deepEqual(phonemeFailure({code:4,stderr:marker+'runtime_sox_missing\n'}),{code:'phoneme_runtime',reason:'runtime_sox_missing'});
const fallback={code:'phoneme_runtime',reason:'runtime_diagnostic_missing'};
for(const error of [{code:3,stderr:warning},{code:4,stderr:warning},{code:3,stderr:marker+'runtime_sox_missing'},{code:4,stderr:marker+'qa_too_short'},{code:3,stderr:marker+'qa_too_short secret'},{code:3,stderr:marker+'qa_unknown'},{code:3,stderr:marker+'qa_too_short\n'+marker+'qa_too_long'},{code:1,stderr:marker+'qa_too_short'}]){
  const result=phonemeFailure(error);assert.deepEqual(result,fallback);assert(!JSON.stringify(result).includes('secret'));
}
assert.deepEqual(phonemeFailure({code:'ENOENT'}),{code:'phoneme_runtime',reason:'runtime_python_missing'});
assert.deepEqual(phonemeFailure({code:'ETIMEDOUT'}),{code:'phoneme_runtime',reason:'runtime_process_interrupted'});
console.log('PASS safe sentinel allowlist, warning-before-QA, runtime/QA separation, malformed or duplicate marker, no raw stderr leak.');
// Exercise the real child-process error contract: stderr warnings can precede the sentinel.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const child=promisify(execFile);
try { await child(process.execPath,['-e',`console.error('SoX not found');console.error('${marker}qa_too_short');process.exit(3)`]); assert.fail('expected rejection'); }
catch(error){assert.deepEqual(phonemeFailure(error),{code:'phoneme_candidate_qa',reason:'qa_too_short'});}
console.log('PASS actual child process stderr/exit code transport.');

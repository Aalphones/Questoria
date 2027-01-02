/** Shared optional recording of a visible, authored instruction. The text may be
 * named question or label by the mechanic; the recording is always a voice asset. */
export interface InstructionAudioConfig {
  readonly question_audio_path?: string;
}

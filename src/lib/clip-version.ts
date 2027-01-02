/**
 * Phones keep the teacher's clips by file name and never ask for them again. Raise this number whenever existing clips are
 * made again (same text, new sound), otherwise phones go on playing the old ones. New texts do not need it.
 */
export const CLIP_VERSION = 2;
export const clipCacheName = (version = CLIP_VERSION) => (version === 1 ? 'teacher-voice' : `teacher-voice-${version}`);

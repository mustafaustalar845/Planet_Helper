// Screening decision table (requirements.md, D1-D6).
// Evaluated in this exact order; the first failing condition wins.

export const OUTCOMES = {
  D1: 'rejected',      // invalid file -> no case
  D2: 'retake',        // image not usable -> keep case, ask for a new photo
  D3: 'unsupported',   // species not supported by the model
  D4: 'unavailable',   // model not ready / not enabled
  D5: 'inconclusive',  // result not reliable enough
  D6: 'provisional',   // show provisional result with model version
};

export function decideScreening({ fileValid, imageUsable, speciesSupported, modelReady, resultAdequate }) {
  if (!fileValid) return 'D1';
  if (!imageUsable) return 'D2';
  if (!speciesSupported) return 'D3';
  if (!modelReady) return 'D4';
  if (!resultAdequate) return 'D5';
  return 'D6';
}

export const REVIEW_STATES = ['not_requested', 'requested', 'reviewed', 'another_photo_requested'];

/** An expert request can be made on an existing case with a usable photo and no active request. */
export function canRequestReview(c) {
  if (!c || c.deleted) return false;
  if (c.outcome?.code === 'retake') return false;
  return c.review.status === 'not_requested' || c.review.status === 'reviewed';
}

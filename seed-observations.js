// Glotemp Seed Observations -- DISABLED.
//
// This file used to hold ~460 fabricated "observations" (invented quotes
// attributed to cities) whose timestamps were computed as "now minus N hours",
// so they always looked like fresh, live check-ins. The owner decided on
// 9 Dec 2026 to stop showing fabricated community content (same decision as
// switching off Living Echo).
//
// The variable is kept, empty, so any page or script that still reads
// window.SEED_OBSERVATIONS gets an empty list instead of an error. The
// original data is preserved in git history (and in a local copy outside the
// repo) -- do not restore it without an owner decision.

(function () {
  'use strict';
  window.SEED_OBSERVATIONS = [];
}());

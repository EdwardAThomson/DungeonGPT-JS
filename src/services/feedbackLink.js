// Link to the central feedback form on the Octonion hub (octonion.io/feedback).
// Feedback for every game is collected there; the query preselects DungeonGPT
// and records where the player came from: the site, and the spot on it
// (`where`: lowercase letters, digits, - and _, up to 40). Members vs free is
// worked out by the hub from the player's sign-in, so it isn't in the link.
// Hub side: octonion-software docs/feedback.md.
const HUB_URL = process.env.REACT_APP_HUB_URL || 'https://octonion.io';

export function feedbackUrl(where) {
  return `${HUB_URL}/feedback?game=dungeongpt&from=dungeongpt.xyz&where=${encodeURIComponent(where)}`;
}

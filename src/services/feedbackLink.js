// Link to the central feedback form on the Octonion hub (octonion.io/feedback).
// Feedback for every game is collected there; the query preselects DungeonGPT
// and records where the player came from. Hub side: octonion-software
// docs/feedback.md.
const HUB_URL = process.env.REACT_APP_HUB_URL || 'https://octonion.io';

export const FEEDBACK_URL = `${HUB_URL}/feedback?game=dungeongpt&from=dungeongpt.xyz`;

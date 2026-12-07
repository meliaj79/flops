// Custom badges shown next to a player's name. Tapping one shows its name in a small card.
// Badges are given out here, by @username, so nobody can give themselves one.

/** Every badge. The look of each is in styles.css (.bdg-<id>). */
export const BADGES = {
  pride: { name: '“I’m the only gay in the village”' },
  dev: { name: 'Developer' },
};

/** @username → its badges. */
export const HOLDERS = {
  lukestrong: ['pride'],
  jack: ['dev'],
};

/** Which portrait of the baby fits the hour: awake in the morning, napping with the ducks by day, asleep at night. */
export type Look = "morning" | "day" | "night";

export function lookFor(hour: number): Look {
  if (hour >= 6 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "day";
  return "night";
}

export const iconFor = (look: Look, px: 32 | 96 | 180 | 192 | 512) => `/icons/app/${look}-${px}.png`;

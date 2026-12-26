/** Daily capacity on a date. `history` must be sorted newest first. */
export const capacityOn = (history, date) =>
  history.find((row) => row.effectiveFrom <= date)?.dailyCapacityHours ?? 0;

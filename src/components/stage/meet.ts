/** The share of the width at which two entrants meet: the middle when level, further out the larger the lead, against the largest there was. */
export const meet = (lead: number, leads: number[]) => 0.5 + (lead / Math.max(1, ...leads.map(Math.abs))) * 0.23;

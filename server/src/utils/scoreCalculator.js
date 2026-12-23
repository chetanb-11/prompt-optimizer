import { AppError } from '../middleware/errorHandler.js';

export const SCORE_WEIGHTS = {
  clarity: 30,
  specificity: 30,
  completeness: 25,
  tokenEfficiency: 15,
};

/**
 * Calculate the overall prompt score (rounded to 1 decimal place)
 * from dimension scores using the 30 / 30 / 25 / 15 weights.
 */
export function calculateOverallScore(scores) {
  let weightedSum = 0;

  for (const [key, weight] of Object.entries(SCORE_WEIGHTS)) {
    const value = scores?.[key]?.score;
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new AppError('Incomplete scoring response from AI model.', 502, 'INVALID_SCORE');
    }
    weightedSum += value * weight;
  }

  return Math.round((weightedSum / 100) * 10) / 10;
}

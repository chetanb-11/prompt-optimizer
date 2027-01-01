import { AppError } from './errorHandler.js';

/**
 * Creates a validation middleware for request body fields.
 * @param {Array<{field: string, type: string, required: boolean, enum?: string[]}>} rules
 */
export function validateBody(rules) {
  return (req, _res, next) => {
    const errors = [];

    for (const rule of rules) {
      let value = req.body[rule.field];

      // Trim string values in-place so downstream code doesn't receive whitespace-only strings
      if (rule.type === 'string' && typeof value === 'string') {
        value = value.trim();
        req.body[rule.field] = value;
      }

      // Check required
      if (rule.required && (value === undefined || value === null || value === '')) {
        errors.push(`"${rule.field}" is required.`);
        continue;
      }

      // Skip optional missing fields
      if (value === undefined || value === null) continue;

      // Check type
      let typeValid = true;
      if (rule.type === 'string' && typeof value !== 'string') {
        errors.push(`"${rule.field}" must be a string.`);
        typeValid = false;
      }
      if (rule.type === 'number' && (typeof value !== 'number' || Number.isNaN(value))) {
        errors.push(`"${rule.field}" must be a number.`);
        typeValid = false;
      }
      if (rule.type === 'array' && !Array.isArray(value)) {
        errors.push(`"${rule.field}" must be an array.`);
        typeValid = false;
      }

      if (!typeValid) continue;

      if (rule.integer) {
        const min = rule.min ?? Number.MIN_SAFE_INTEGER;
        const max = rule.max ?? Number.MAX_SAFE_INTEGER;
        if (!Number.isSafeInteger(value) || value < min || value > max) {
          if (rule.min !== undefined && rule.max !== undefined) {
            errors.push(`"${rule.field}" must be an integer between ${rule.min} and ${rule.max}.`);
          } else if (rule.min !== undefined) {
            errors.push(`"${rule.field}" must be an integer >= ${rule.min}.`);
          } else if (rule.max !== undefined) {
            errors.push(`"${rule.field}" must be an integer <= ${rule.max}.`);
          } else {
            errors.push(`"${rule.field}" must be a whole number.`);
          }
        }
      }

      if (Array.isArray(value)) {
        if (value.length < rule.minItems || value.length > rule.maxItems) {
          errors.push(rule.field + ' must contain between ' + rule.minItems + ' and ' + rule.maxItems + ' items.');
        }
        if (rule.itemEnum && value.some(item => !rule.itemEnum.includes(item))) {
          errors.push(rule.field + ' contains an unsupported item.');
        }
        // itemStrings maps each required text field of an item to its maximum length.
        if (rule.itemStrings && value.some(item => Object.entries(rule.itemStrings).some(([key, maxLength]) =>
          typeof item?.[key] !== 'string' || !item[key].trim() || item[key].length > maxLength))) {
          errors.push(rule.field + ' contains an invalid item.');
        }
      }

      // Check enum
      if (rule.enum && !rule.enum.includes(value)) {
        errors.push(`"${rule.field}" must be one of: ${rule.enum.join(', ')}.`);
      }

      // Check max length for strings
      if (rule.maxLength && typeof value === 'string' && value.length > rule.maxLength) {
        errors.push(`"${rule.field}" exceeds maximum length of ${rule.maxLength} characters.`);
      }
    }

    if (errors.length > 0) {
      return next(new AppError(errors.join(' '), 400, 'VALIDATION_ERROR'));
    }

    next();
  };
}

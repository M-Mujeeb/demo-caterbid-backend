import Joi from "joi";

import Joi from "joi";

export const createBidSchema = Joi.object({
  requestId: Joi.string()
    .trim()
    .required()
    .messages({
      "any.required": "Request ID is required.",
      "string.base": "Request ID must be a string.",
    }),

  amountCents: Joi.number()
    .integer()
    .min(1)
    .required()
    .messages({
      "any.required": "Bid amount is required.",
      "number.base": "Bid amount must be a number.",
      "number.min": "Bid amount must be at least 1 cent.",
    }),

  currency: Joi.string()
    .trim()
    .uppercase()
    .length(3)
    .default("USD")
    .messages({
      "string.length": "Currency must be a 3-letter ISO code (e.g., USD).",
    }),

  description: Joi.string()
    .max(1000)
    .allow("")
    .optional()
    .messages({
      "string.max": "Description must be 1000 characters or less.",
    }),

  fileUrl: Joi.string()
    .uri()
    .allow("")
    .optional()
    .messages({
      "string.uri": "File URL must be a valid URI.",
    }),
});

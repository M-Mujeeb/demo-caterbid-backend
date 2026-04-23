import Joi from "joi";

export const createRequestSchema = Joi.object({
  title: Joi.string()
    .trim()
    .min(3)
    .max(200)
    .required()
    .messages({
      "string.base": "Title must be a string.",
      "string.empty": "Title cannot be empty.",
      "string.min": "Title must be at least 3 characters.",
      "string.max": "Title cannot exceed 200 characters.",
      "any.required": "Title is required.",
    }),

  budget: Joi.number()
    .min(1)
    .required()
    .messages({
      "number.base": "Budget must be a number.",
      "number.min": "Budget must be at least 1.",
      "any.required": "Budget is required.",
    }),

  peopleCount: Joi.number()
    .integer()
    .min(1)
    .required()
    .messages({
      "number.base": "People count must be a number.",
      "number.min": "There must be at least 1 person.",
      "any.required": "People count is required.",
    }),

  date: Joi.date()
    .iso()
    .min('now')
    .required()
    .messages({
      "date.base": "Date must be a valid date.",
      "date.min": "Date cannot be in the past.",
      "any.required": "Date is required.",
    }),

  location: Joi.object({
    lat: Joi.number()
      .min(-90)
      .max(90)
      .required()
      .messages({
        "number.base": "Latitude must be a number.",
        "number.min": "Latitude must be at least -90.",
        "number.max": "Latitude cannot exceed 90.",
        "any.required": "Latitude is required.",
      }),

    lng: Joi.number()
      .min(-180)
      .max(180)
      .required()
      .messages({
        "number.base": "Longitude must be a number.",
        "number.min": "Longitude must be at least -180.",
        "number.max": "Longitude cannot exceed 180.",
        "any.required": "Longitude is required.",
      }),
  })
    .required()
    .messages({
      "object.base": "Location must be an object with latitude and longitude.",
      "any.required": "Location is required.",
    }),
});

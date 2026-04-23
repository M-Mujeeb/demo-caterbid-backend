
import Joi from "joi";

// export const createRequesteeSchema = Joi.object({
//   name: Joi.string().min(2).max(80).required(),
//   email: Joi.string().email().required(),
//   phonenumber: Joi.string().pattern(/^[0-9]{7,15}$/).optional(),
//   company: Joi.string().optional(),
//   department: Joi.string().optional(),
//   password: Joi.string().min(6).required()   // ⬅️ NEW
// });

export const updateRequesteeSchema = Joi.object({
  name: Joi.string().min(2).max(80).optional(),
  email: Joi.string().email().optional(),
  // company: Joi.string().optional(),
  // department: Joi.string().optional()
  phoneNumber: Joi.string().pattern(/^[0-9]{7,15}$/).optional(),
  isverified: Joi.boolean().optional(),
});

export const updateProviderSchema = Joi.object({
  name: Joi.string().min(2).max(80).optional(),
  email: Joi.string().email().optional(),
  phoneNumber: Joi.string().pattern(/^[0-9]{7,15}$/).optional(),
  // companyName: Joi.string().optional(),
  isverified: Joi.boolean().optional(),
  location: Joi.object({
    lat: Joi.number().required(),
    lng: Joi.number().required()
  }).optional()
});

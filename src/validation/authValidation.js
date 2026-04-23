import Joi from "joi";
//this validation check is also updated to not allow location on sign up and only through the api endpoint /location
export const signupSchema = Joi.object({
  role: Joi.string().valid("provider", "requestee").required(),

  name: Joi.string().min(2).max(80).required(),
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
  phoneNumber: Joi.string().pattern(/^[0-9]{7,15}$/).optional(),

  // companyName: Joi.string().when("role", {
  //   is: "provider",
  //   then: Joi.required(),
  //   otherwise: Joi.forbidden()
  // }),

  location: Joi.forbidden() //  No location allowed during signup
});

export const verifySchema = Joi.object({
  role: Joi.string().valid("provider", "requestee").required(),
  email: Joi.string().email().required(),
  otp: Joi.string().length(6).pattern(/^\d{6}$/).required()
});


export const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});


// Forgot Password
export const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().required()
});

// Step 1: Verify Reset OTP
export const verifyResetOtpSchema = Joi.object({
  email: Joi.string().email().required(),
  otp: Joi.string().length(6).pattern(/^\d{6}$/).required()
});

// Step 2: Set New Password (after OTP verified)
export const setNewPasswordSchema = Joi.object({
  email: Joi.string().email().required(),
  newPassword: Joi.string().min(6).required()
});

//updating the location for provider.
export const updateLocationSchema = Joi.object({
  lat: Joi.number().required(),
  lng: Joi.number().required()
});

//change password
export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required(),
  newPassword: Joi.string().min(8).required()
});

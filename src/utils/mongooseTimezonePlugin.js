// utils/mongooseTimezonePlugin.js
import moment from "moment-timezone";

const formatDate = (val) =>
  moment(val).tz("Asia/Karachi").format("YYYY-MM-DD HH:mm:ss");

export const mongooseTimezonePlugin = (schema) => {
  const applyTransform = (ret) => {
    for (const key in ret) {
      if (ret[key] instanceof Date) {
        ret[key] = formatDate(ret[key]);
      } else if (typeof ret[key] === "object" && ret[key] !== null) {
        // Recursively handle nested objects (like populated docs)
        applyTransform(ret[key]);
      }
    }
  };

  const transformFn = (doc, ret) => {
    applyTransform(ret);
    return ret;
  };

  // Apply for both JSON and Object transforms
  schema.set("toJSON", { transform: transformFn });
  schema.set("toObject", { transform: transformFn });
};

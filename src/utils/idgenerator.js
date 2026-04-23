// helpers/idGenerator.js
export const generateReqId = () => {
  const randomPart = Math.floor(100000 + Math.random() * 900000); // 6 digits
  const timestampPart = Date.now().toString().slice(-4); // last 4 digits of timestamp
  return `RI-${randomPart}${timestampPart}`;
};

export const generateBidId = () => {
  const randomPart = Math.floor(100000 + Math.random() * 900000);
  const timestampPart = Date.now().toString().slice(-4);
  return `BI-${randomPart}${timestampPart}`;
};

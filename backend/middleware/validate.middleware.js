const { isValidObjectId } = require("../utils/validation");

const validateObjectIdParam = (paramName = "id", label = "resource") => (
  req,
  res,
  next
) => {
  if (!isValidObjectId(req.params[paramName])) {
    return res.status(400).json({ message: `Invalid ${label} ID` });
  }
  next();
};

module.exports = {
  validateObjectIdParam,
};

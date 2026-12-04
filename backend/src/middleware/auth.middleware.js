import jwt from "jsonwebtoken";

export const protect = (req, res, next) => {
  try {
    const token = req.cookies.hrms_token;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = decoded;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired session",
    });
  }
};

export const adminOnly = (req, res, next) => {
  if (!["ADMIN", "SUPER_ADMIN"].includes(req.user?.role)) {
    return res.status(403).json({
      success: false,
      message: "Admin permission required",
    });
  }

  next();
};

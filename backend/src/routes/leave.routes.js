
import express from "express";

import {
  getLeaves,
  getLeaveById,
  createLeave,
  approveLeave,
  rejectLeave,
} from "../controllers/leave.controller.js";

import {
  protect,
  adminOnly,
} from "../middleware/auth.middleware.js";

const router = express.Router();

// All leave routes require HR Admin authentication
router.use(protect, adminOnly);

router.get("/", getLeaves);
router.get("/:id", getLeaveById);
router.post("/", createLeave);

router.patch("/:id/approve", approveLeave);
router.patch("/:id/reject", rejectLeave);

export default router;
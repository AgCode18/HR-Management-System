import express from "express";

import {
  getAttendance,
  markAttendance,
  checkIn,
  checkOut,
  updateAttendance,
} from "../controllers/attendance.controller.js";

import { protect, adminOnly } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(protect, adminOnly);

router.get("/", getAttendance);
router.post("/mark", markAttendance);
router.post("/check-in", checkIn);
router.post("/check-out", checkOut);
router.put("/:id", updateAttendance);

export default router;

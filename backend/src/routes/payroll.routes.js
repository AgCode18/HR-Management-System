import express from "express";

import {
  getPayrolls,
  getPayrollById,
  generatePayroll,
  approvePayroll,
  markPayrollPaid,
} from "../controllers/payroll.controller.js";

import { protect, adminOnly } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(protect, adminOnly);

router.get("/", getPayrolls);
router.get("/:id", getPayrollById);

router.post("/generate", generatePayroll);

router.patch("/:id/approve", approvePayroll);
router.patch("/:id/paid", markPayrollPaid);

export default router;

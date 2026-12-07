import express from "express";

import {
  getSalaryStructures,
  createSalaryStructure,
  updateSalaryStructure,
} from "../controllers/salary.controller.js";

import { protect, adminOnly } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(protect, adminOnly);

router.get("/", getSalaryStructures);
router.post("/", createSalaryStructure);
router.put("/:id", updateSalaryStructure);

export default router;

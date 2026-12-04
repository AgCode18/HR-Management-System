import express from "express";

import { login, logout, getProfile } from "../controllers/auth.controller.js";

import { protect, adminOnly } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post("/login", login);
router.post("/logout", protect, logout);
router.get("/me", protect, adminOnly, getProfile);

export default router;

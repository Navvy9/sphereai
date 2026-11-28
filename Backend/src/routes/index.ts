import { Router } from "express";
import authRoutes from "./auth";
import userRoutes from "./user";
import documentsRoutes from "./documents";
import chatRoutes from "./chat";

const router = Router();

router.get("/", (req, res) => {
    res.status(200).json({ message: "Welcome to SphereAI Backend!" });
});

router.use("/auth", authRoutes);
router.use("/user", userRoutes);
router.use("/documents", documentsRoutes);
router.use("/chat", chatRoutes);

export default router;
import type { Express } from "express";
import express from "express";
import { createServer, type Server } from "http";
import { setupAuth, isAuthenticated } from "./replitAuth";
import multer from "multer";
import path from "path";
import fs from "fs";
import { db } from "./db";

// Configure multer for file uploads
const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  dest: uploadDir,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/jpg",
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only PDF and image files are allowed."));
    }
  },
});

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Example: get current user
  app.get("/api/auth/user", isAuthenticated, async (req: any, res) => {
    try {
      res.json({ userId: req.user.claims.sub });
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // File upload route
  app.post(
    "/api/upload/id-proof",
    isAuthenticated,
    upload.single("idProof"),
    async (req: any, res) => {
      try {
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }
        const fileUrl = `/uploads/${req.file.filename}`;
        res.json({ url: fileUrl, message: "File uploaded successfully" });
      } catch (error) {
        console.error("Error uploading file:", error);
        res.status(500).json({ message: "File upload failed" });
      }
    },
  );

  // ✅ Disease report submission (MySQL insert)
  app.post("/api/disease-reports", isAuthenticated, async (req: any, res) => {
    try {
      const {
        fullName,
        age,
        gender,
        phone,
        diseaseType,
        symptoms,
        dateOfOnset,
        location,
      } = req.body;

      await db.query(
        `INSERT INTO disease_reports 
        (fullName, age, gender, phone, diseaseType, symptoms, dateOfOnset, location) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          fullName,
          age,
          gender,
          phone,
          diseaseType,
          JSON.stringify(symptoms),
          dateOfOnset,
          location,
        ],
      );

      res.status(201).json({ message: "✅ Disease report saved successfully" });
    } catch (error) {
      console.error("Error inserting disease report:", error);
      res.status(500).json({ error: "Failed to save report" });
    }
  });

  // Serve uploaded files
  app.use("/uploads", express.static(uploadDir));

  const httpServer = createServer(app);
  return httpServer;
}

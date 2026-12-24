
require("dotenv").config()

const dns = require("dns")
dns.setServers(["8.8.8.8", "1.1.1.1"])

const express = require("express")
const cors = require("cors")
const mongoose = require("mongoose")
const cloudinary = require("cloudinary").v2
const multer = require("multer")

const app = express()
const PORT = process.env.PORT || 5000

// Middleware
app.use(express.json())
app.use(cors())

// Cloudinary configuration
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true
})

// MongoDB connection
const conn = mongoose.createConnection(process.env.MONGO_URI)

conn.on("connected", () => {
  console.log("Successfully connected to MongoDB Atlas!")
})

conn.on("error", (err) => {
  console.error("MongoDB Atlas connection error:", err)
})

// Databases
const passkeyDB = conn.useDb("bday")
const photoDB = conn.useDb("photo")

// ===============================
// SCHEMAS
// ===============================

// Birthday password schema
const bdayschema = new mongoose.Schema({
  pass: {
    type: String,
    required: true
  }
})

// Photos schema
const photoschema = new mongoose.Schema({
  imgid: {
    type: String,
    required: true
  }
})

// ===============================
// MODELS
// ===============================

const Bdaypass = passkeyDB.model(
  "Bdaypass",
  bdayschema,
  "bdaypass"
)

const Photo = photoDB.model(
  "Photo",
  photoschema,
  "images"
)

// ===============================
// MULTER CONFIGURATION
// ===============================

const storage = multer.memoryStorage()

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true)
    } else {
      cb(new Error("Only image files are allowed"))
    }
  }
})

// ===============================
// CLOUDINARY UPLOAD FUNCTION
// ===============================

const uploadToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {

    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "sow-newyear",
        resource_type: "image"
      },
      (error, result) => {
        if (error) {
          return reject(error)
        }

        resolve(result)
      }
    )

    stream.end(buffer)
  })
}

// ===============================
// LOGIN ROUTE
// ===============================

app.post("/login", async (req, res) => {
  try {
    const { pass } = req.body

    const user = await Bdaypass.findOne()

    if (user && pass === user.pass) {
      return res.status(200).json({
        success: true,
        message: "crct pass"
      })
    }

    return res.status(401).json({
      success: false,
      message: "wrong pass"
    })

  } catch (err) {
    console.log("LOGIN ERROR:", err)

    return res.status(500).json({
      success: false,
      message: "server error"
    })
  }
})

// ===============================
// UPLOAD PHOTOS TO CLOUDINARY
// ===============================

app.post(
  "/photo/upload",
  upload.array("photos", 10),
  async (req, res) => {
    try {

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          message: "Please select photos"
        })
      }

      const savedPhotos = []

      for (const file of req.files) {

        // Upload image to Cloudinary
        const result = await uploadToCloudinary(file.buffer)

        // Save Cloudinary public ID in MongoDB
        const savedPhoto = await Photo.create({
          imgid: result.public_id
        })

        savedPhotos.push(savedPhoto)
      }

      return res.status(201).json({
        success: true,
        message: "Photos uploaded successfully",
        photos: savedPhotos
      })

    } catch (error) {
      console.log("UPLOAD ERROR:", error)

      return res.status(500).json({
        success: false,
        message: "Photo upload failed"
      })
    }
  }
)

// ===============================
// GET PHOTOS
// ===============================

app.get("/photo", async (req, res) => {
  try {

    const photos = await Photo.find()

    const result = photos.map((photo) => {

      const imageUrl = cloudinary.url(photo.imgid, {
        secure: true,
        resource_type: "image"
      })

      return {
        _id: photo._id,
        imgid: imageUrl
      }
    })

    return res.status(200).json(result)

  } catch (error) {
    console.log("PHOTOS ERROR:", error)

    return res.status(500).json({
      success: false,
      message: "Unable to get Photos"
    })
  }
})

// ===============================
// TEST CLOUDINARY
// ===============================

app.get("/test-cloudinary", (req, res) => {

  const imageUrl = cloudinary.url("bs1", {
    secure: true,
    resource_type: "image"
  })

  res.json({
    success: true,
    url: imageUrl
  })
})

// ===============================
// SERVER
// ===============================

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})

import path from "path"
import { fileURLToPath } from "url"
import express from "express"
import dotenv from "dotenv"
import cookieParser from "cookie-parser"

import authRoutes from "./routes/auth.routes.js"
import messageRoutes from "./routes/message.routes.js"
import userRoutes from "./routes/user.routes.js"

import connectToMongoDB from "./DB/connectToMongoDB.js"

dotenv.config()

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const frontendDistPath = path.resolve(__dirname, "../Frontend/dist")

const app = express()
const PORT = process.env.PORT || 3000

app.use(express.json())
app.use(cookieParser())

app.use("/api/auth", authRoutes)
app.use("/api/messages", messageRoutes)
app.use("/api/users", userRoutes)

app.use(express.static(frontendDistPath))

app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) {
        return next()
    }
    res.sendFile(path.join(frontendDistPath, "index.html"))
})

app.use((err, req, res, next) => {
    if (
        err.name === "MongooseError" ||
        err.name === "MongoNetworkError" ||
        err.message?.includes("buffering timed out")
    ) {
        console.warn("[AI Studio] Database offline — returning mock empty response")
        if (req.method === "GET") {
            return res.json(req.path.endsWith("s") || req.path.endsWith("s/") ? [] : {})
        }
        return res.status(503).json({ error: "Service temporarily unavailable (database offline)" })
    }
    next(err)
})

app.listen(PORT, "0.0.0.0", () => {
    connectToMongoDB()
    console.log(`Server is running on http://0.0.0.0:${PORT}`)
})
import mongoose from "mongoose";

mongoose.set("bufferCommands", false);

const connectToMongoDB = async () => {
    try {
        const uri = process.env.MONGO_DB_URI || "mongodb://localhost/mock";
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 2000 });
        console.log("Connected to MongoDB");
    } catch (error) {
        console.warn("MongoDB not connected — some features may not work:", error.message);
    }
};

export default connectToMongoDB;
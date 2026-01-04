require("dotenv").config();

const express = require("express");
const cors = require("cors");
const fetch = require("node-fetch");
const mongoose = require("mongoose");

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' })); // For image uploads

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const MONGODB_URI = process.env.MONGODB_URI;

// MongoDB Connection
mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log("✅ MongoDB connected successfully");
  })
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err);
  });

// ===== PRODUCT SCHEMA & MODEL =====
const productSchema = new mongoose.Schema({
  category: {
    type: String,
    required: true,
    enum: ['medicines', 'patanjali', 'ayurvedic', 'allopathic', 'general', 'babycare']
  },
  name: {
    type: String,
    required: true
  },
  image: {
    type: String,
    required: true
  },
  mrp: {
    type: Number,
    required: true
  },
  discount: {
    type: Number,
    default: 0
  },
  price: {
    type: Number,
    required: true
  },
  isCustomImage: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Product = mongoose.model("Product", productSchema);

// ===== ROOT ROUTE =====
app.get("/", (req, res) => {
  res.json({
    message: "🏥 Mathur Medicose Backend API",
    status: "✅ Server is running",
    endpoints: {
      chatbot: "POST /chat",
      products: {
        getAll: "GET /products",
        getByCategory: "GET /products/:category",
        add: "POST /products",
        update: "PUT /products/:id",
        delete: "DELETE /products/:id"
      }
    }
  });
});

// ===== CHATBOT ROUTE (Existing) =====
app.post("/chat", async (req, res) => {
  try {
    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "http://localhost",
          "X-Title": "Mathur Medicose Chatbot"
        },
        body: JSON.stringify({
          model: "mistralai/mistral-7b-instruct",
          messages: [
            {
              role: "system",
              content:
                "You are a medical assistant chatbot for Mathur Medicose & Ayurvedic Store. Suggest OTC medicines, dosage, precautions and advise doctor consultation when needed."
            },
            {
              role: "user",
              content: req.body.message
            }
          ]
        })
      }
    );

    const data = await response.json();
    res.json(data);
  } catch (err) {
    console.error("SERVER ERROR:", err);
    res.status(500).json({ error: "AI backend error" });
  }
});

// ===== PRODUCT ROUTES =====

// 1. Get all products
app.get("/products", async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 });
    res.json(products);
    console.log(`✅ Fetched ${products.length} products`);
  } catch (err) {
    console.error("❌ Error fetching products:", err);
    res.status(500).json({ error: "Failed to fetch products" });
  }
});

// 2. Get products by category
app.get("/products/:category", async (req, res) => {
  try {
    const products = await Product.find({ category: req.params.category });
    res.json(products);
    console.log(`✅ Fetched ${products.length} products from ${req.params.category}`);
  } catch (err) {
    console.error("❌ Error fetching products by category:", err);
    res.status(500).json({ error: "Failed to fetch products" });
  }
});

// 3. Add new product
app.post("/products", async (req, res) => {
  try {
    const { category, name, image, mrp, discount, price, isCustomImage } = req.body;
    
    // Validation
    if (!category || !name || !mrp || price === undefined) {
      return res.status(400).json({ 
        success: false, 
        error: "Missing required fields: category, name, mrp, price" 
      });
    }

    const product = new Product({
      category,
      name,
      image,
      mrp,
      discount: discount || 0,
      price,
      isCustomImage: isCustomImage || false
    });
    
    await product.save();
    
    console.log(`✅ Product added: ${name} in ${category}`);
    res.json({ 
      success: true, 
      product,
      message: "Product added successfully" 
    });
  } catch (err) {
    console.error("❌ Error adding product:", err);
    res.status(500).json({ 
      success: false, 
      error: "Failed to add product",
      details: err.message 
    });
  }
});

// 4. Update product
app.put("/products/:id", async (req, res) => {
  try {
    const product = await Product.findByIdAndUpdate(
      req.params.id, 
      req.body, 
      { new: true, runValidators: true }
    );
    
    if (!product) {
      return res.status(404).json({ 
        success: false, 
        error: "Product not found" 
      });
    }
    
    console.log(`✅ Product updated: ${product.name}`);
    res.json({ 
      success: true, 
      product,
      message: "Product updated successfully" 
    });
  } catch (err) {
    console.error("❌ Error updating product:", err);
    res.status(500).json({ 
      success: false, 
      error: "Failed to update product",
      details: err.message 
    });
  }
});

// 5. Delete product
app.delete("/products/:id", async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    
    if (!product) {
      return res.status(404).json({ 
        success: false, 
        error: "Product not found" 
      });
    }
    
    console.log(`✅ Product deleted: ${product.name}`);
    res.json({ 
      success: true,
      message: "Product deleted successfully",
      deletedProduct: product.name
    });
  } catch (err) {
    console.error("❌ Error deleting product:", err);
    res.status(500).json({ 
      success: false, 
      error: "Failed to delete product",
      details: err.message 
    });
  }
});

// ===== ERROR HANDLING MIDDLEWARE =====
app.use((err, req, res, next) => {
  console.error("💥 Unhandled error:", err);
  res.status(500).json({ 
    success: false,
    error: "Internal server error",
    message: err.message 
  });
});

// ===== 404 HANDLER =====
app.use((req, res) => {
  res.status(404).json({ 
    success: false,
    error: "Route not found",
    requestedUrl: req.originalUrl
  });
});

// ===== START SERVER =====
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
  console.log(`🔗 API URL: http://localhost:${PORT}`);
  console.log(`📡 Endpoints available:
    - POST /chat (Chatbot)
    - GET /products (Get all products)
    - GET /products/:category (Get by category)
    - POST /products (Add product)
    - PUT /products/:id (Update product)
    - DELETE /products/:id (Delete product)
  `);
});

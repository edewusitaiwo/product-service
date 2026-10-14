import mongoose, { set } from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
    },

    price: {
      type: Number,
      required: [true, 'Product price is required'],
    },

    category: {
      type: String,
      trim: true,
      set: (value) => {
        return value
          .trim()
          .toLowerCase()
          .replace(/\b\w/g, (char) => char.toUpperCase());
      },
    },

    images: [{ type: String }],

    averageRating: {
      type: Number,
      min: 0,
      max: 5,
      default: 0,
    },

    description: {
      type: String,
      required: [true, 'Product description is required'],
    },

  
    stock: {
      type: Number,
      required: [true, 'Product stock is required'],
      min: [0, 'Stock cannot be negative'],
      default: 0,
    },

    lowStockThreshold: {
      type: Number,
      min: [0, 'Low stock threshold cannot be negative'],
      default: 3,
    },
  
  },
  {
    timestamps: true,
  },
);

const Product = mongoose.model('Product', productSchema);

export default Product;

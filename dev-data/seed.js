import 'dotenv/config';
import mongoose from 'mongoose';

import Product from '../model.js';
import connectDB from './db.js';
import products from './products.json' with { type: 'json' };
import cloudinary from '../config/cloudinary.js';
import path from 'path';

const importsData = async () => {
  try {
    await connectDB();

    await Product.deleteMany();

    const uploadedProducts = [];

    for (const product of products) {
      const mainImage = await cloudinary.uploader.upload(
        path.join('dev-data', product.image),
        {
          folder: 'products',
        },
      );

      const galleryImages = [];

      for (const image of product.images) {
        const result = await cloudinary.uploader.upload(
          path.join('dev-data', image),
          {
            folder: 'products',
          },
        );

        galleryImages.push(result.secure_url);
      }

      uploadedProducts.push({
        ...product,
        image: mainImage.secure_url,
        images: galleryImages,
      });
    }
    await Product.create(uploadedProducts);

    console.log('Products successfully loaded into database');

    process.exit();
  } catch (error) {
    console.error(error);

    process.exit(1);
  }
};

const deleteData = async () => {
  try {
    await connectDB();

    await Product.deleteMany();

    console.log('Products successfully deleted');

    process.exit();
  } catch (error) {
    console.error(error);

    process.exit(1);
  }
};

if (process.argv[2] === '--import') {
  importsData();
} else if (process.argv[2] === '--delete') {
  deleteData();
}

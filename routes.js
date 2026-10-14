import express from 'express';

import { protect, restrictTo } from './middelware.js';
import {
  createProduct,
  getProducts,
  getProduct,
  updateProduct,
  deleteProduct,
  getProductDashBoardStats,
  getRelatedProducts,
  getAdminAllProducts,
  getCategories,
  decreaseStock,
  increaseStock,
} from './controllers.js';
import upload from './multer/multer.js';

const router = express.Router();

router
  .route('/')
  .get(getProducts)
  .post(upload.array('images', 10), createProduct);

router.route('/admin/all-products').get(protect, getAdminAllProducts);

router.route('/:id/increase-stock').patch(protect, increaseStock);

router.route('/:id/decrease-stock').patch(protect, decreaseStock);

router.route('/admin/categories').get(protect, getCategories);

router.route('/admin/dashboard').get(protect, getProductDashBoardStats);

router.route('/:id/related').get(getRelatedProducts);

router
  .route('/:id')
  .get(getProduct)
  .patch(protect, upload.array('images', 10), updateProduct)
  .delete(protect, deleteProduct);

export default router;

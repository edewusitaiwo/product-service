import Product from './model.js';
import catchAsync from './utils/catchAsync.js';
import AppError from './utils/appError.js';
import APIFeatures from './utils/apiFeatures.js';
import cloudinary from './config/cloudinary.js';
import streamifier from 'streamifier';
import { getAllReviews, getProductReviews } from './helpers/reviewsService.js';
import { publishProductStockEvent } from './helpers/publishProductEvent.js';

export const uploadToCloudinary = (file) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'ecommerce-products',
      },
      (err, result) => {
        if (err) {
          reject(err);
        } else {
          resolve(result);
        }
      },
    );
    streamifier.createReadStream(file.buffer).pipe(stream);
  });
};

export const createProduct = catchAsync(async (req, res, next) => {
  if (!req.files?.length) {
    return next(new AppError('At least one product image is required', 400));
  }

  const images = [];

  for (const file of req.files) {
    const result = await uploadToCloudinary(file);

    images.push(result.secure_url);
  }

  const product = await Product.create({
    ...req.body,
    images,
  });

  res.status(201).json({
    status: 'success',
    data: {
      product,
    },
  });
});

export const increaseStock = catchAsync(async (req, res, next) => {
  const { quantity } = req.body;
  const productId = req.params.id;

  if (!quantity || quantity <= 0) {
    return next(new AppError('A valid quantity is required', 400));
  }

  const updatedProduct = await Product.findByIdAndUpdate(
    productId,
    { $inc: { stock: quantity } },
    { returnDocument: 'after', runValidators: true },
  );

  if (!updatedProduct) {
    return next(new AppError('Product not found', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      product: updatedProduct,
    },
  });
});

export const decreaseStock = catchAsync(async (req, res, next) => {
  const { quantity } = req.body;
  const productId = req.params.id;

  if (!quantity || quantity <= 0) {
    return next(new AppError('A valid quantity is required', 400));
  }

  const updatedProduct = await Product.findOneAndUpdate(
    {
      _id: productId,
      stock: { $gte: quantity },
    },
    {
      $inc: { stock: -quantity },
    },
    {
      returnDocument: 'after',
    },
  );

  if (!updatedProduct) {
    return next(
      new AppError(
        'Product is out of stock or requested quantity exceeds available stock',
        400,
      ),
    );
  }

  try {
    const currentStock = Number(updatedProduct?.stock);
    if (updatedProduct && !isNaN(currentStock)) {
      const lowStockThreshold = 3;
      const adminId = req.user?.id;

      if (updatedProduct.stock === 0) {
        publishProductStockEvent('stock.out', updatedProduct, adminId);
      } else if (updatedProduct.stock <= lowStockThreshold) {
        publishProductStockEvent('stock.low', updatedProduct, adminId);
      }
    }
  } catch (err) {
    console.error(err.message);
  }

  res.status(200).json({
    status: 'success',
    data: {
      product: updatedProduct,
    },
  });
});

export const getProducts = catchAsync(async (req, res, next) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;

  const features = new APIFeatures(
    Product.find({ stock: { $gt: 0 } }),
    req.query,
  )
    .filter()
    .search()
    .sort()
    .limitFields();

  let products = await features.query.lean();

  const reviews = (await getAllReviews()) || [];

  let productsWithReviews = products.map((product) => {
    const productId = product._id.toString();

    const productReviews = reviews.filter(
      (review) =>
        review && review.product && review.product.toString() === productId,
    );

    const ratingsQuantity = productReviews.length;

    const averageRating =
      ratingsQuantity > 0
        ? productReviews.reduce((sum, review) => sum + review.rating, 0) /
          ratingsQuantity
        : 0;

    return {
      ...product,
      reviews: productReviews,
      ratingsQuantity,
      averageRating: Number(averageRating.toFixed(1)),
    };
  });

  if (req.query.sort === 'averageRating') {
    productsWithReviews.sort((a, b) => a.averageRating - b.averageRating);
  }
  if (req.query.sort === '-averageRating') {
    productsWithReviews.sort((a, b) => b.averageRating - a.averageRating);
  }
  if (req.query.sort === 'ratingsQuantity') {
    productsWithReviews.sort((a, b) => a.ratingsQuantity - b.ratingsQuantity);
  }
  if (req.query.sort === '-ratingsQuantity') {
    productsWithReviews.sort((a, b) => b.ratingsQuantity - a.ratingsQuantity);
  }

  const totalProducts = productsWithReviews.length;
  const totalPages = Math.ceil(totalProducts / limit);

  const skip = (page - 1) * limit;

  productsWithReviews = productsWithReviews.slice(skip, skip + limit);

  res.status(200).json({
    status: 'success',
    results: productsWithReviews.length,
    data: {
      currentPage: page,
      totalPages,
      totalProducts,
      limit,
      products: productsWithReviews,
    },
  });
});

export const getAdminAllProducts = catchAsync(async (req, res, next) => {
  const features = new APIFeatures(Product.find(), req.query)
    .filter()
    .search()
    .sort()
    .limitFields();

  let products = await features.query.lean();

  const reviews = await getAllReviews();

  let productsWithReviews = products.map((product) => {
    const productId = product._id.toString();

    const productReviews = reviews.filter(
      (review) => review.product.toString() === productId,
    );

    const ratingsQuantity = productReviews.length;

    const averageRating =
      ratingsQuantity > 0
        ? productReviews.reduce((sum, review) => sum + review.rating, 0) /
          ratingsQuantity
        : 0;

    return {
      ...product,
      reviews: productReviews,
      ratingsQuantity,
      averageRating: Number(averageRating.toFixed(1)),
    };
  });

  // Sort by average rating
  if (req.query.sort === 'averageRating') {
    productsWithReviews.sort((a, b) => a.averageRating - b.averageRating);
  }

  if (req.query.sort === '-averageRating') {
    productsWithReviews.sort((a, b) => b.averageRating - a.averageRating);
  }

  // Sort by number of ratings
  if (req.query.sort === 'ratingsQuantity') {
    productsWithReviews.sort((a, b) => a.ratingsQuantity - b.ratingsQuantity);
  }

  if (req.query.sort === '-ratingsQuantity') {
    productsWithReviews.sort((a, b) => b.ratingsQuantity - a.ratingsQuantity);
  }

  res.status(200).json({
    status: 'success',
    results: productsWithReviews.length,
    data: {
      products: productsWithReviews,
    },
  });
});

export const getCategories = catchAsync(async (req, res, next) => {
  const categories = await Product.distinct('category');

  res.status(200).json({
    status: 'success',
    results: categories.length,
    data: {
      categories,
    },
  });
});

export const getProduct = catchAsync(async (req, res, next) => {
  const product = await Product.findById(req.params.id).lean();

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  const reviewData = await getProductReviews(product._id);

  res.status(200).json({
    status: 'success',
    data: {
      product: {
        ...product,
        reviews: reviewData.reviews,
        ratingsQuantity: reviewData.ratingsQuantity,
        averageRating: reviewData.averageRating,
      },
    },
  });
});

export const getRelatedProducts = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const currentProduct = await Product.findById(id).lean();

  if (!currentProduct) {
    return next(new AppError('Product not found', 404));
  }

  const text = `${currentProduct.title || ''} ${currentProduct.description || ''}`;

  const keywords = [
    ...new Set(
      text
        .toLowerCase()
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .filter((word) => word.length > 5),
    ),
  ];

  const relatedProducts = await Product.aggregate([
    {
      $match: {
        _id: { $ne: currentProduct?._id },
      },
    },

    {
      $addFields: {
        relevanceScore: {
          $add: [
            {
              $cond: [
                {
                  $eq: [
                    { $toLower: '$category' },
                    (currentProduct.category || '').toLowerCase(),
                  ],
                },
                5,
                0,
              ],
            },

            {
              $multiply: [
                3,
                {
                  $size: {
                    $filter: {
                      input: keywords,
                      as: 'keyword',
                      cond: {
                        $regexMatch: {
                          input: { $toLower: '$title' },
                          regex: '$$keyword',
                        },
                      },
                    },
                  },
                },
              ],
            },

            {
              $size: {
                $filter: {
                  input: keywords,
                  as: 'keyword',
                  cond: {
                    $regexMatch: {
                      input: { $toLower: '$description' },
                      regex: '$$keyword',
                    },
                  },
                },
              },
            },
          ],
        },
      },
    },

    {
      $match: {
        relevanceScore: { $gt: 0 },
      },
    },

    {
      $sort: {
        relevanceScore: -1,
      },
    },

    {
      $limit: 5,
    },

    {
      $project: {
        relevanceScore: 0,
      },
    },
  ]);

  const reviews = (await getAllReviews()) || [];

  const productsWithReviews = relatedProducts.map((product) => {
    const productId = product._id.toString();

    const productReviews = reviews.filter(
      (review) =>
        review && review.product && review.product.toString() === productId,
    );

    const ratingsQuantity = productReviews.length;

    const averageRating =
      ratingsQuantity > 0
        ? productReviews.reduce((sum, review) => sum + review.rating, 0) /
          ratingsQuantity
        : 0;

    return {
      ...product,
      reviews: productReviews,
      ratingsQuantity,
      averageRating: Number(averageRating.toFixed(1)),
    };
  });

  res.status(200).json({
    status: 'success',
    results: productsWithReviews.length,
    data: {
      products: productsWithReviews,
    },
  });
});

const getPublicIdFromUrl = (url) => {
  if (!url || typeof url !== 'string') return null;

  const uploadPart = url.split('/upload/')[1];

  if (!uploadPart) return null;

  const withOutVersion = uploadPart.replace(/^v\d+\//, '');
  return withOutVersion.replace(/\.[^/.]+$/, '');
};

export const deleteProduct = catchAsync(async (req, res, next) => {
  const product = await Product.findById(req.params.id);

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  if (product.images) {
    const publicId = getPublicIdFromUrl(product.images);

    if (publicId) {
      await cloudinary.uploader.destroy(publicId);
    }
  }

  if (product.images?.length) {
    await Promise.all(
      product.images.map(async (imageUrl) => {
        const publicId = getPublicIdFromUrl(imageUrl);

        if (publicId) {
          await cloudinary.uploader.destroy(publicId);
        }
      }),
    );
  }

  await Product.findByIdAndDelete(req.params.id).lean();

  res.status(204).json({
    status: 'success',
    data: null,
  });
});

export const updateProduct = catchAsync(async (req, res, next) => {
  const product = await Product.findById(req.params.id);

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  const existingImages =
    req.body.existingImages !== undefined
      ? Array.isArray(req.body.existingImages)
        ? req.body.existingImages
        : [req.body.existingImages]
      : product.images;

  const imagesToDelete = (product.images || []).filter(
    (imageUrl) => !existingImages.includes(imageUrl),
  );

  await Promise.all(
    imagesToDelete.map(async (imageUrl) => {
      const oldPublicId = getPublicIdFromUrl(imageUrl);

      if (oldPublicId) {
        await cloudinary.uploader.destroy(oldPublicId);
      }
    }),
  );

  let newImages = [];

  if (req.files?.length) {
    newImages = await Promise.all(
      req.files.map(async (file) => {
        const result = await uploadToCloudinary(file);

        return result.secure_url;
      }),
    );
  }

  req.body.images = [...existingImages, ...newImages];

  if (req.body.existingImages !== undefined) {
    delete req.body.existingImages;
  }

  const updatedProduct = await Product.findByIdAndUpdate(
    req.params.id,
    req.body,
    {
      returnDocument: 'after',
      runValidators: true,
    },
  ).lean();

  try {
    const currentStock = Number(updatedProduct?.stock);
    if (updatedProduct && !isNaN(currentStock)) {
      const lowStockThreshold = 3;
      const adminId = req.user?.id;

      if (updatedProduct.stock === 0) {
        publishProductStockEvent('stock.out', updatedProduct, adminId);
      } else if (updatedProduct.stock <= lowStockThreshold) {
        publishProductStockEvent('stock.low', updatedProduct, adminId);
      }
    }
  } catch (err) {
    console.error(err.message);
  }

  res.status(200).json({
    status: 'success',
    data: {
      product: updatedProduct,
    },
  });
});

export const getProductDashBoardStats = catchAsync(async (req, res, next) => {
  const [stats] = await Product.aggregate([
    {
      $group: {
        _id: null,
        totalProducts: { $sum: 1 },
      },
    },
  ]);

  const products = await Product.find();
  const reviewMap = await getAllReviews();

  const productsWithReviews = products?.map((product) => {
    const reviewData = reviewMap[product._id] || {
      reviews: [],
      ratingsQuantity: 0,
      averageRating: 0,
    };

    return {
      ...product.toObject(),
      reviews: reviewData.reviews,
      ratingsQuantity: reviewData.ratingsQuantity,
      averageRating: reviewData.averageRating,
    };
  });

  res.status(200).json({
    status: 'success',
    data: {
      stats: {
        totalProducts: stats?.totalProducts || 0,
      },
      results: productsWithReviews.length,
      products: productsWithReviews,
    },
  });
});

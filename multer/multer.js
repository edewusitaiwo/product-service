import multer from 'multer';
import pkg from 'multer-storage-cloudinary';
import cloudinary from '../config/cloudinary.js';

const upload = multer({
  storage: multer.memoryStorage(),
});

export default upload;

import express from 'express';
import qs from 'qs';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import compression from 'compression';

import productRouter from './routes.js';
import globalErrorHandler from './errorController.js';

const app = express();

app.set('query parser', (str) => qs.parse(str));

app.use(express.json());
app.use(morgan('dev'));
app.use(helmet());
app.use(compression());

app.use('/api/v1/products', productRouter);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
});

app.use(limiter);

app.use(globalErrorHandler);

app.get('/', (req, res) => {
  res.json({
    message: 'Product Service is running',
  });
});

export default app;

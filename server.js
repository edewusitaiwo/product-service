import app from './app.js';
import connectDB from './dev-data/db.js';

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Product Service running on port ${PORT}`);
  });
};

startServer();

class APIFeatures {
  constructor(query, queryString) {
    this.query = query;
    this.queryString = queryString;
  }

  filter() {
    const queryObj = { ...this.queryString };

    const excludedFields = ['page', 'sort', 'limit', 'fields', 'keyword'];

    excludedFields.forEach((el) => delete queryObj[el]);

    let queryStr = JSON.stringify(queryObj);

    queryStr = queryStr.replace(/\b(gte|gt|lte|lt)\b/g, (match) => `$${match}`);

    this.query = this.query.find(JSON.parse(queryStr));

    // Category matching
    if (this.queryString.category) {
      const category = this.queryString.category.trim();

      const words = category
        .split(/\s+and\s+/i)
        .map((word) => word.trim())
        .filter(Boolean);

      this.query = this.query.find({
        category: {
          $in: [
            new RegExp(`^${category}$`, 'i'),
            ...words.map((word) => new RegExp(`^${word}$`, 'i')),
          ],
        },
      });
    }

    return this;
  }

  sort() {
    if (this.queryString.sort) {
      const sortBy = this.queryString.sort.split(',').join(' ');

      this.query = this.query.sort(sortBy);
    } else {
      this.query = this.query.sort('-createdAt');
    }

    return this;
  }

  limitFields() {
    if (this.queryString.fields) {
      const fields = this.queryString.fields.split(',').join(' ');

      this.query = this.query.select(fields);
    } else {
      this.query = this.query.select('-__v');
    }

    return this;
  }

  pagination() {
    const page = Number(this.queryString.page) || 1;
    const limit = Number(this.queryString.limit) || 15;

    const skip = (page - 1) * limit;

    this.query = this.query.skip(skip).limit(limit);

    return this;
  }

  search() {
    if (this.queryString.keyword) {
      this.query = this.query.find({
        $or: [
          {
            name: {
              $regex: new RegExp(this.queryString.keyword, 'i'),
            },
          },
          {
            description: {
              $regex: new RegExp(this.queryString.keyword, 'i'),
            },
          },
        ],
      });
    }

    return this;
  }
}

export default APIFeatures;

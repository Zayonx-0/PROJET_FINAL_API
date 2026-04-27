const Product = require('../models/Product');

exports.getAllProducts = async (req, res) => {
  try {
    const data = await Product.findAll({ order: [['id', 'ASC']] });
    res.json({ data });
  } catch (error) {
    res.status(500).json({
      message: 'Erreur récupération produits',
      error: error.message,
    });
  }
};

exports.getProductById = async (req, res) => {
  try {
    const data = await Product.findByPk(req.params.id);
    if (!data) {
      return res.status(404).json({ message: 'Produit introuvable' });
    }
    res.json({ data });
  } catch (error) {
    res.status(500).json({
      message: 'Erreur récupération produit',
      error: error.message,
    });
  }
};

exports.createProduct = async (req, res) => {
  try {
    const { name, price, description } = req.body;

    if (!name || price === undefined) {
      return res.status(400).json({
        message: 'name et price sont obligatoires',
      });
    }

    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      return res.status(400).json({
        message: 'Le prix doit être un nombre valide.',
      });
    }

    const data = await Product.create({
      name,
      price: numericPrice,
      description,
      stock: 0,
    });

    res.status(201).json({
      message: 'Produit ajouté',
      data,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Erreur ajout produit',
      error: error.message,
    });
  }
};

exports.updateProduct = async (req, res) => {
  try {
    const data = await Product.findByPk(req.params.id);

    if (!data) {
      return res.status(404).json({ message: 'Produit introuvable' });
    }

    const nextPrice =
      req.body.price !== undefined ? Number(req.body.price) : Number(data.price);

    if (Number.isNaN(nextPrice) || nextPrice < 0) {
      return res.status(400).json({
        message: 'Le prix doit être un nombre valide.',
      });
    }

    await data.update({
      name: req.body.name ?? data.name,
      price: nextPrice,
      description: req.body.description ?? data.description,
    });

    res.json({
      message: 'Produit modifié',
      data,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Erreur modification produit',
      error: error.message,
    });
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    const data = await Product.findByPk(req.params.id);

    if (!data) {
      return res.status(404).json({ message: 'Produit introuvable' });
    }

    await data.destroy();

    res.json({
      message: 'Produit supprimé',
    });
  } catch (error) {
    res.status(500).json({
      message: 'Erreur suppression produit',
      error: error.message,
    });
  }
};
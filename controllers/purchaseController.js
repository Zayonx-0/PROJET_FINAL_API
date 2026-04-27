const sequelize = require('../config/db');
const Purchase = require('../models/Purchase');
const Product = require('../models/Product');

exports.getAllPurchases = async (req, res) => {
  try {
    const data = await Purchase.findAll({
      include: [{ model: Product, attributes: ['id', 'name', 'price', 'stock'] }],
      order: [['id', 'DESC']],
    });

    res.json({ data });
  } catch (error) {
    res.status(500).json({
      message: 'Erreur récupération achats',
      error: error.message,
    });
  }
};

exports.createPurchase = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const { product_id, quantity, purchase_price, date } = req.body;

    const numericQuantity = Number(quantity);
    const numericPurchasePrice = Number(purchase_price);

    if (!product_id || !numericQuantity || numericPurchasePrice === undefined || !date) {
      await transaction.rollback();
      return res.status(400).json({
        message: 'product_id, quantity, purchase_price et date sont obligatoires',
      });
    }

    if (Number.isNaN(numericQuantity) || numericQuantity <= 0) {
      await transaction.rollback();
      return res.status(400).json({
        message: 'La quantité doit être supérieure à 0.',
      });
    }

    if (Number.isNaN(numericPurchasePrice) || numericPurchasePrice < 0) {
      await transaction.rollback();
      return res.status(400).json({
        message: "Le prix d'achat doit être valide.",
      });
    }

    const product = await Product.findByPk(product_id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!product) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Produit introuvable' });
    }

    const data = await Purchase.create(
      {
        product_id,
        quantity: numericQuantity,
        purchase_price: numericPurchasePrice,
        date,
      },
      { transaction }
    );

    product.stock += numericQuantity;
    await product.save({ transaction });

    await transaction.commit();

    res.status(201).json({
      message: 'Achat ajouté',
      data,
    });
  } catch (error) {
    await transaction.rollback();
    res.status(500).json({
      message: 'Erreur ajout achat',
      error: error.message,
    });
  }
};

exports.deletePurchase = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const data = await Purchase.findByPk(req.params.id, { transaction });

    if (!data) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Achat introuvable' });
    }

    const product = await Product.findByPk(data.product_id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!product) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Produit introuvable' });
    }

    if (product.stock < data.quantity) {
      await transaction.rollback();
      return res.status(400).json({
        message: `Impossible de supprimer cet achat : le stock actuel (${product.stock}) est inférieur à la quantité de cet achat (${data.quantity}).`,
      });
    }

    product.stock -= data.quantity;
    await product.save({ transaction });

    await data.destroy({ transaction });

    await transaction.commit();

    res.json({
      message: 'Achat supprimé',
    });
  } catch (error) {
    await transaction.rollback();
    res.status(500).json({
      message: 'Erreur suppression achat',
      error: error.message,
    });
  }
};
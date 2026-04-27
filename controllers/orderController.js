const sequelize = require('../config/db');
const Order = require('../models/Order');
const Client = require('../models/Client');
const Product = require('../models/Product');
const OrderProduct = require('../models/OrderProduct');

const loadOrderWithDetails = async (id) => {
  return Order.findByPk(id, {
    include: [
      { model: Client, attributes: ['id', 'name', 'email'] },
      { model: Product, through: { attributes: ['quantity'] } },
    ],
  });
};

const normalizeProducts = (products) => {
  if (!Array.isArray(products) || products.length === 0) {
    throw new Error('La commande doit contenir au moins un produit.');
  }

  const merged = new Map();

  for (const item of products) {
    const productId = Number(item.product_id);
    const quantity = Number(item.quantity);

    if (!productId || Number.isNaN(productId)) {
      throw new Error('Chaque produit doit avoir un product_id valide.');
    }

    if (!quantity || Number.isNaN(quantity) || quantity <= 0) {
      throw new Error('Chaque produit doit avoir une quantité supérieure à 0.');
    }

    const existing = merged.get(productId) || 0;
    merged.set(productId, existing + quantity);
  }

  return Array.from(merged.entries()).map(([product_id, quantity]) => ({
    product_id,
    quantity,
  }));
};

const mapById = (items, idKey = 'id') => {
  const output = new Map();
  items.forEach((item) => output.set(item[idKey], item));
  return output;
};

const buildPreviousOrderItems = (order) => {
  if (!Array.isArray(order.Products)) return [];
  return order.Products.map((product) => ({
    product_id: product.id,
    quantity: Number(product.OrderProduct?.quantity || 1),
  }));
};

exports.getAllOrders = async (req, res) => {
  try {
    const data = await Order.findAll({
      include: [
        { model: Client, attributes: ['id', 'name', 'email'] },
        { model: Product, through: { attributes: ['quantity'] } },
      ],
      order: [['id', 'ASC']],
    });

    res.json({ data });
  } catch (error) {
    res.status(500).json({
      message: 'Erreur récupération commandes',
      error: error.message,
    });
  }
};

exports.getOrderById = async (req, res) => {
  try {
    const data = await loadOrderWithDetails(req.params.id);

    if (!data) {
      return res.status(404).json({ message: 'Commande introuvable' });
    }

    res.json({ data });
  } catch (error) {
    res.status(500).json({
      message: 'Erreur récupération commande',
      error: error.message,
    });
  }
};

exports.createOrder = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const { client_id, date, products } = req.body;

    if (!client_id || !date) {
      await transaction.rollback();
      return res.status(400).json({
        message: 'client_id et date sont obligatoires',
      });
    }

    const client = await Client.findByPk(client_id, { transaction });
    if (!client) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Client introuvable' });
    }

    const normalizedItems = normalizeProducts(products);
    const productIds = normalizedItems.map((item) => item.product_id);

    const lockedProducts = await Product.findAll({
      where: { id: productIds },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (lockedProducts.length !== productIds.length) {
      await transaction.rollback();
      return res.status(404).json({
        message: 'Un ou plusieurs produits sont introuvables.',
      });
    }

    const productMap = mapById(lockedProducts);
    let computedTotal = 0;

    for (const item of normalizedItems) {
      const product = productMap.get(item.product_id);

      if (product.stock < item.quantity) {
        await transaction.rollback();
        return res.status(400).json({
          message: `Stock insuffisant pour le produit #${product.id} (${product.name}). Stock disponible : ${product.stock}, demandé : ${item.quantity}.`,
        });
      }

      computedTotal += Number(product.price) * item.quantity;
    }

    const order = await Order.create(
      {
        client_id,
        date,
        total: Number(computedTotal.toFixed(2)),
      },
      { transaction }
    );

    await OrderProduct.bulkCreate(
      normalizedItems.map((item) => ({
        order_id: order.id,
        product_id: item.product_id,
        quantity: item.quantity,
      })),
      { transaction }
    );

    for (const item of normalizedItems) {
      const product = productMap.get(item.product_id);
      product.stock -= item.quantity;
      await product.save({ transaction });
    }

    await transaction.commit();

    const data = await loadOrderWithDetails(order.id);

    res.status(201).json({
      message: 'Commande ajoutée',
      data,
    });
  } catch (error) {
    await transaction.rollback();
    res.status(500).json({
      message: 'Erreur ajout commande',
      error: error.message,
    });
  }
};

exports.updateOrder = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const { client_id, date, products } = req.body;

    const order = await Order.findByPk(req.params.id, {
      include: [{ model: Product, through: { attributes: ['quantity'] } }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Commande introuvable' });
    }

    if (!client_id || !date) {
      await transaction.rollback();
      return res.status(400).json({
        message: 'client_id et date sont obligatoires',
      });
    }

    const client = await Client.findByPk(client_id, { transaction });
    if (!client) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Client introuvable' });
    }

    const previousItems = buildPreviousOrderItems(order);
    const normalizedNewItems = normalizeProducts(products);

    const allProductIds = Array.from(
      new Set([
        ...previousItems.map((item) => item.product_id),
        ...normalizedNewItems.map((item) => item.product_id),
      ])
    );

    const lockedProducts = await Product.findAll({
      where: { id: allProductIds },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (lockedProducts.length !== allProductIds.length) {
      await transaction.rollback();
      return res.status(404).json({
        message: 'Un ou plusieurs produits sont introuvables.',
      });
    }

    const productMap = mapById(lockedProducts);

    // 1. On remet le stock de l’ancienne commande
    for (const item of previousItems) {
      const product = productMap.get(item.product_id);
      product.stock += item.quantity;
      await product.save({ transaction });
    }

    // 2. On vérifie la nouvelle commande
    let computedTotal = 0;

    for (const item of normalizedNewItems) {
      const product = productMap.get(item.product_id);

      if (product.stock < item.quantity) {
        await transaction.rollback();
        return res.status(400).json({
          message: `Stock insuffisant pour le produit #${product.id} (${product.name}). Stock disponible : ${product.stock}, demandé : ${item.quantity}.`,
        });
      }

      computedTotal += Number(product.price) * item.quantity;
    }

    // 3. On applique la nouvelle sortie de stock
    for (const item of normalizedNewItems) {
      const product = productMap.get(item.product_id);
      product.stock -= item.quantity;
      await product.save({ transaction });
    }

    await order.update(
      {
        client_id,
        date,
        total: Number(computedTotal.toFixed(2)),
      },
      { transaction }
    );

    await OrderProduct.destroy({
      where: { order_id: order.id },
      transaction,
    });

    await OrderProduct.bulkCreate(
      normalizedNewItems.map((item) => ({
        order_id: order.id,
        product_id: item.product_id,
        quantity: item.quantity,
      })),
      { transaction }
    );

    await transaction.commit();

    const data = await loadOrderWithDetails(order.id);

    res.json({
      message: 'Commande modifiée',
      data,
    });
  } catch (error) {
    await transaction.rollback();
    res.status(500).json({
      message: 'Erreur modification commande',
      error: error.message,
    });
  }
};

exports.deleteOrder = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const order = await Order.findByPk(req.params.id, {
      include: [{ model: Product, through: { attributes: ['quantity'] } }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Commande introuvable' });
    }

    const previousItems = buildPreviousOrderItems(order);
    const productIds = previousItems.map((item) => item.product_id);

    if (productIds.length > 0) {
      const lockedProducts = await Product.findAll({
        where: { id: productIds },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      const productMap = mapById(lockedProducts);

      for (const item of previousItems) {
        const product = productMap.get(item.product_id);
        product.stock += item.quantity;
        await product.save({ transaction });
      }
    }

    await OrderProduct.destroy({
      where: { order_id: order.id },
      transaction,
    });

    await order.destroy({ transaction });

    await transaction.commit();

    res.json({
      message: 'Commande supprimée',
    });
  } catch (error) {
    await transaction.rollback();
    res.status(500).json({
      message: 'Erreur suppression commande',
      error: error.message,
    });
  }
};
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const sequelize = require('./config/db');

const Product = require('./models/Product');
const Client = require('./models/Client');
const Order = require('./models/Order');
const OrderProduct = require('./models/OrderProduct');
const Purchase = require('./models/Purchase');

const productRoutes = require('./routes/productRoutes');
const clientRoutes = require('./routes/clientRoutes');
const orderRoutes = require('./routes/orderRoutes');
const purchaseRoutes = require('./routes/purchaseRoutes');

Client.hasMany(Order, { foreignKey: 'client_id' });
Order.belongsTo(Client, { foreignKey: 'client_id' });

Order.belongsToMany(Product, {
  through: OrderProduct,
  foreignKey: 'order_id',
  otherKey: 'product_id',
});
Product.belongsToMany(Order, {
  through: OrderProduct,
  foreignKey: 'product_id',
  otherKey: 'order_id',
});

Product.hasMany(Purchase, { foreignKey: 'product_id' });
Purchase.belongsTo(Product, { foreignKey: 'product_id' });

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
  res.json({ message: 'API gestion commandes opérationnelle' });
});

app.use('/products', productRoutes);
app.use('/clients', clientRoutes);
app.use('/orders', orderRoutes);
app.use('/purchases', purchaseRoutes);

const PORT = process.env.PORT || 3000;

sequelize
  .authenticate()
  .then(() => {
    console.log('Connexion à MySQL réussie');

    app.listen(PORT, () => {
      console.log(`Serveur démarré sur le port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Erreur de connexion à MySQL :', error.message);
  });
const express = require('express');
const router = express.Router();
const controller = require('../controllers/purchaseController');

router.get('/', controller.getAllPurchases);
router.post('/', controller.createPurchase);
router.delete('/:id', controller.deletePurchase);

module.exports = router;
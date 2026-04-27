const Client = require('../models/Client');

exports.getAllClients = async (req, res) => {
  try {
    const data = await Client.findAll({ order: [['id', 'ASC']] });
    res.json({ data });
  } catch (error) {
    res.status(500).json({ message: 'Erreur récupération clients', error: error.message });
  }
};

exports.getClientById = async (req, res) => {
  try {
    const data = await Client.findByPk(req.params.id);
    if (!data) return res.status(404).json({ message: 'Client introuvable' });
    res.json({ data });
  } catch (error) {
    res.status(500).json({ message: 'Erreur récupération client', error: error.message });
  }
};

exports.createClient = async (req, res) => {
  try {
    const { name, email, phone } = req.body;
    if (!name || !email) {
      return res.status(400).json({ message: 'name et email sont obligatoires' });
    }
    const data = await Client.create({ name, email, phone });
    res.status(201).json({ message: 'Client ajouté', data });
  } catch (error) {
    res.status(500).json({ message: 'Erreur ajout client', error: error.message });
  }
};

exports.updateClient = async (req, res) => {
  try {
    const data = await Client.findByPk(req.params.id);
    if (!data) return res.status(404).json({ message: 'Client introuvable' });

    await data.update({
      name: req.body.name ?? data.name,
      email: req.body.email ?? data.email,
      phone: req.body.phone ?? data.phone,
    });

    res.json({ message: 'Client modifié', data });
  } catch (error) {
    res.status(500).json({ message: 'Erreur modification client', error: error.message });
  }
};

exports.deleteClient = async (req, res) => {
  try {
    const data = await Client.findByPk(req.params.id);
    if (!data) return res.status(404).json({ message: 'Client introuvable' });
    await data.destroy();
    res.json({ message: 'Client supprimé' });
  } catch (error) {
    res.status(500).json({ message: 'Erreur suppression client', error: error.message });
  }
};
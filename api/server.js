const os = require('os');
const express = require('express');
const { createClient } = require('redis');

const app = express();

// Configuration lue depuis les variables d'environnement
// (on pourra les changer sans toucher au code : compose, Kubernetes...)
const PORT = process.env.PORT || 3000;
const REDIS_HOST = process.env.REDIS_HOST || 'localhost';
const REDIS_PORT = process.env.REDIS_PORT || 6379;

const redis = createClient({ url: `redis://${REDIS_HOST}:${REDIS_PORT}` });
redis.on('error', (err) => console.error('Erreur Redis :', err.message));

// Utile plus tard pour les "probes" Kubernetes
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Incrémente le compteur dans Redis et renvoie sa valeur
// "served_by" = nom du conteneur/pod : très pratique pour montrer la scalabilité en démo
app.get('/api/visits', async (req, res) => {
  try {
    const visits = await redis.incr('visits');
    res.json({ visits, served_by: os.hostname() });
  } catch (err) {
    res.status(500).json({ error: 'Redis indisponible' });
  }
});

(async () => {
  await redis.connect();
  app.listen(PORT, () => console.log(`API démarrée sur le port ${PORT}`));
})();

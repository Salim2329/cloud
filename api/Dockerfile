# ---------- Étape 1 : installation des dépendances ----------
FROM node:20-alpine AS builder
WORKDIR /app

# On copie d'abord package.json seul : Docker met cette couche en cache
# et ne réinstalle les dépendances que si package.json change
COPY package*.json ./
RUN npm install --omit=dev

# ---------- Étape 2 : image finale, légère ----------
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

# On ne récupère que le résultat de l'étape 1 + notre code
COPY --from=builder /app/node_modules ./node_modules
COPY server.js ./

# Sécurité : ne pas exécuter l'application en root
USER node

EXPOSE 3000
CMD ["node", "server.js"]

# Image Nginx légère (Alpine), version fixée pour la reproductibilité
FROM nginx:1.27-alpine

# Notre configuration remplace celle par défaut
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Notre page web
COPY index.html /usr/share/nginx/html/index.html

EXPOSE 80

# Pas de CMD : l'image nginx démarre déjà le serveur toute seule
